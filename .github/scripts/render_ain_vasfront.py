#!/usr/bin/env python3
"""Render short, Hungarian Vasfront v4.1 promo videos for staging."""

from __future__ import annotations

import argparse
import asyncio
import math
import re
import shutil
import subprocess
import tempfile
import textwrap
import time
import sys
import urllib.request
from pathlib import Path


VOICE = "hu-HU-TamasNeural"
FPS = 30
PALETTE = ("0x0A0E14", "0x00E5FF", "0x76FF03")
PHONE_RE = re.compile(r"(?<!\w)(?:\+?36[\s().-]*)?(?:\d[\s().-]*){8,}(?!\w)")
EMAIL_RE = re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.IGNORECASE)

PROMOS = {
    "vasfront-tiktok-9x16": {
        "size": (1080, 1920),
        "target_seconds": 15,
        "pause_seconds": 0.30,
        "subtitle_font_size": 52,
        "subtitle_margin": 170,
        "shots": [
            (
                "ÁLLJ MEG - TE ÜLSZ BE!",
                "Állj meg - itt te ugrasz be a harcba!",
            ),
            (
                "HÁROM FRAKCIÓ",
                "Válassz három frakció közül, építs bázist, és vezesd seregedet.",
            ),
            (
                "10 KÜLDETÉS",
                "Tíz küldetés vár, RTS-parancsnokságtól az azonnali FPS-beülésig.",
            ),
            (
                "PRÓBÁLD KI INGYEN",
                "Próbáld ki ingyen a Vasfront v4.1-et, és csatlakozz a csatához még ma!",
            ),
        ],
    },
    "vasfront-youtube-16x9": {
        "size": (1920, 1080),
        "target_seconds": 45,
        "pause_seconds": 0.70,
        "subtitle_font_size": 40,
        "subtitle_margin": 90,
        "shots": [
            (
                "VASFRONT v4.1",
                "A Vasfront v4.1-ben a parancsod minden csatát megváltoztat.",
            ),
            (
                "RTS PARANCSNOKSÁG",
                "Építs bázist, gyűjts erőforrást, és vezesd hadseregedet valós időben.",
            ),
            (
                "VÖRÖS VAS",
                "Válassz a Vörös Vas, a Kék Szövetség vagy az Arany Konzorcium közül.",
            ),
            (
                "KÉK SZÖVETSÉG",
                "Mindhárom frakció saját egységekkel és taktikával vár.",
            ),
            (
                "ARANY KONZORCIUM",
                "Ismerd meg a három frakció eltérő harcmodorát és egységeit.",
            ),
            (
                "10 KÜLDETÉSES HADJÁRAT",
                "Tíz küldetéses hadjárat vezet a felderítéstől a végső összecsapásig.",
            ),
            (
                "RTS -> FPS BEÜLÉS",
                "A megfelelő pillanatban indul az RTS-ből az FPS BEÜLÉS: vedd át a katona irányítását.",
            ),
            (
                "PRÓBÁLD KI INGYEN",
                "A taktikai nézetben te célzol, miközben sereged tovább harcol. Próbáld ki ingyen a Vasfront v4.1-et, és vezesd győzelemre a frakciódat!",
            ),
        ],
    },
}


def checked_run(command: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
    return subprocess.run(command, check=True, text=True, **kwargs)


def check_copy() -> None:
    copy = "\n".join(
        text for promo in PROMOS.values() for shot in promo["shots"] for text in shot
    )
    if EMAIL_RE.search(copy) or PHONE_RE.search(copy):
        raise ValueError("Promo copy contains a possible email address or phone number.")
    print("0-PII promo copy check passed.")


async def synthesize(text: str, destination: Path) -> None:
    import edge_tts

    await edge_tts.Communicate(text, VOICE).save(str(destination))


def media_duration(path: Path) -> float:
    output = checked_run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        capture_output=True,
    )
    return float(output.stdout.strip())


def find_chromium() -> str | None:
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser"):
        binary = shutil.which(name)
        if binary:
            return binary
    return None


def capture_game_frame(
    server: subprocess.Popen[bytes],
    chrome: str,
    output: Path,
    width: int,
    height: int,
    mode: str,
) -> bool:
    del server
    url = f"http://127.0.0.1:4173/index.html?promo={mode}"
    command = [
        "timeout",
        "60",
        chrome,
        "--headless=new",
        "--enable-unsafe-swiftshader",
        "--no-sandbox",
        "--hide-scrollbars",
        f"--window-size={width},{height}",
        "--virtual-time-budget=8000",
        "--run-all-compositor-stages-before-draw",
        f"--screenshot={output}",
        url,
    ]
    try:
        subprocess.run(
            command,
            check=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=70,
        )
    except subprocess.TimeoutExpired:
        return False
    return output.is_file() and output.stat().st_size > 1000


def srt_time(seconds: float) -> str:
    milliseconds = round(seconds * 1000)
    hours, milliseconds = divmod(milliseconds, 3_600_000)
    minutes, milliseconds = divmod(milliseconds, 60_000)
    whole_seconds, milliseconds = divmod(milliseconds, 1000)
    return f"{hours:02}:{minutes:02}:{whole_seconds:02},{milliseconds:03}"


def allocate_frames(durations: list[float], total_frames: int) -> list[int]:
    total_weight = sum(durations)
    exact = [duration * total_frames / total_weight for duration in durations]
    frames = [math.floor(value) for value in exact]
    remainder = total_frames - sum(frames)
    order = sorted(range(len(exact)), key=lambda index: exact[index] - frames[index], reverse=True)
    for index in order[:remainder]:
        frames[index] += 1
    return frames


def build_scene(
    *,
    title: str,
    index: int,
    count: int,
    destination: Path,
    work_dir: Path,
    width: int,
    height: int,
    frame_count: int,
    background: Path | None = None,
) -> None:
    title_file = work_dir / f"title-{index}.txt"
    title_file.write_text(title, encoding="utf-8")
    duration = frame_count / FPS
    font = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    landscape = width > height
    title_size = 82 if landscape else 46
    label_size = 28 if landscape else 20
    title_y = "h*0.39" if landscape else "h*0.36"
    label_y = "h*0.08"
    counter_y = "h*0.88"
    if background is not None and background.is_file():
        scene_source = [
            "-i",
            str(background),
        ]
        base_filters = (
            "scale=iw:ih,"
            f"drawbox=x=0:y=0:w=iw:h=ih:color={PALETTE[0]}@0.20:t=fill,"
            f"drawbox=x=0:y=0:w=iw:h=12:color={PALETTE[1]}:t=fill,"
            f"drawbox=x=0:y=ih-16:w=iw:h=16:color={PALETTE[2]}:t=fill,"
            f"drawbox=x=0:y=ih*0.19+10*sin(t*1.5):w=iw:h=3:color={PALETTE[1]}@0.45:t=fill,"
        )
    else:
        scene_source = []
        base_filters = (
            f"drawbox=x=0:y=0:w=iw:h=12:color={PALETTE[1]}:t=fill,"
            f"drawbox=x=0:y=ih-16:w=iw:h=16:color={PALETTE[2]}:t=fill,"
            f"drawbox=x=0:y=ih*0.19+10*sin(t*1.5):w=iw:h=3:color={PALETTE[1]}@0.45:t=fill,"
            f"drawbox=x=iw*0.08:y=ih*0.25:w=iw*0.84:h=ih*0.45:color=0x121822@0.92:t=fill,"
            f"drawbox=x=iw*0.08:y=ih*0.25:w=iw*0.015:h=ih*0.45:color={PALETTE[2]}:t=fill,"
        )
    filters = (
        base_filters +
        f"drawtext=fontfile={font}:text='VASFRONT v4.1':fontcolor={PALETTE[1]}:fontsize={label_size}:x=(w-text_w)/2:y={label_y},"
        f"drawtext=fontfile={font}:text='AI-GENERÁLT NARRÁCIÓ | EU AI ACT 50. CIKK':fontcolor=white:fontsize={label_size // 2}:x=(w-text_w)/2:y={label_y}+{label_size + 12},"
        f"drawtext=fontfile={font}:textfile={title_file}:fontcolor={PALETTE[2]}:fontsize={title_size}:x=(w-text_w)/2:y={title_y}:line_spacing=16:borderw=2:bordercolor=0x0A0E14,"
        f"drawtext=fontfile={font}:text='{index + 1:02d} / {count:02d}':fontcolor={PALETTE[1]}:fontsize={label_size}:x=(w-text_w)/2:y={counter_y}"
    )
    command = [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
    ]
    if scene_source:
        command.extend(["-loop", "1", "-framerate", str(FPS), *scene_source])
    else:
        command.extend([
            "-f",
            "lavfi",
            "-i",
            f"color=c={PALETTE[0]}:s={width}x{height}:r={FPS}:d={duration:.6f}",
        ])
    command.extend([
        "-vf",
        filters,
        "-frames:v",
        str(frame_count),
        "-an",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        str(destination),
    ])
    checked_run(command)


def fit_audio(source: Path, destination: Path, duration: float) -> None:
    source_duration = media_duration(source)
    tempo = source_duration / duration
    if not 0.5 <= tempo <= 2.0:
        raise ValueError(f"TTS segment tempo {tempo:.2f} is outside FFmpeg's safe range.")
    checked_run(
        [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(source),
            "-af",
            f"atempo={tempo:.6f},apad,atrim=duration={duration:.6f}",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(destination),
        ]
    )


def render_promo(name: str, spec: dict[str, object], output_dir: Path) -> None:
    width, height = spec["size"]
    shots = spec["shots"]
    output_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=f"{name}-") as temp:
        work_dir = Path(temp)
        game_rts: Path | None = None
        game_fps: Path | None = None
        chrome = find_chromium()
        assets_dir = Path.cwd() / "app" / "src" / "main" / "assets"
        server: subprocess.Popen[bytes] | None = None
        if chrome and assets_dir.is_dir():
            server = subprocess.Popen(
                [sys.executable, "-m", "http.server", "4173", "--bind", "127.0.0.1"],
                cwd=assets_dir,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            for _ in range(20):
                if server.poll() is not None:
                    break
                try:
                    with urllib.request.urlopen(
                        "http://127.0.0.1:4173/index.html", timeout=1
                    ):
                        break
                except Exception:
                    time.sleep(0.25)
            game_rts = work_dir / "game-rts.png"
            game_fps = work_dir / "game-fps.png"
            if not capture_game_frame(server, chrome, game_rts, width, height, "rts"):
                game_rts = None
            if not capture_game_frame(server, chrome, game_fps, width, height, "fps"):
                game_fps = None
        speech_files: list[Path] = []
        speech_durations: list[float] = []
        for index, (_, sentence) in enumerate(shots):
            speech_path = work_dir / f"speech-{index}.mp3"
            asyncio.run(synthesize(sentence, speech_path))
            speech_files.append(speech_path)
            speech_durations.append(media_duration(speech_path))

        weights = [
            speech_duration + float(spec["pause_seconds"])
            for speech_duration in speech_durations
        ]
        total_frames = round(float(spec["target_seconds"]) * FPS)
        scene_frames = allocate_frames(weights, total_frames)
        scene_videos: list[Path] = []
        scene_audio: list[Path] = []
        captions: list[str] = []
        start = 0.0
        for index, ((title, sentence), speech_path, frame_count) in enumerate(
            zip(shots, speech_files, scene_frames, strict=True)
        ):
            duration = frame_count / FPS
            speech_budget = duration - min(float(spec["pause_seconds"]), duration * 0.2)
            audio_path = work_dir / f"audio-{index}.wav"
            video_path = work_dir / f"scene-{index}.mp4"
            fit_audio(speech_path, audio_path, speech_budget)
            build_scene(
                title=title,
                index=index,
                count=len(shots),
                destination=video_path,
                work_dir=work_dir,
                width=width,
                height=height,
                frame_count=frame_count,
                background=(game_fps if index % 3 == 2 else game_rts),
            )
            scene_audio.append(audio_path)
            scene_videos.append(video_path)
            end = start + duration
            captions.append(
                f"{index + 1}\n{srt_time(start)} --> {srt_time(end)}\n"
                f"{textwrap.fill(sentence, width=28 if height > width else 58)}\n"
            )
            start = end

        video_list = work_dir / "videos.txt"
        video_list.write_text(
            "".join(f"file '{path}'\n" for path in scene_videos), encoding="utf-8"
        )
        audio_list = work_dir / "audio.txt"
        audio_list.write_text(
            "".join(f"file '{path}'\n" for path in scene_audio), encoding="utf-8"
        )
        base_video = work_dir / "base.mp4"
        base_audio = work_dir / "narration.wav"
        checked_run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                str(video_list),
                "-c",
                "copy",
                str(base_video),
            ]
        )
        checked_run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                str(audio_list),
                "-c:a",
                "pcm_s16le",
                str(base_audio),
            ]
        )
        srt_path = output_dir / f"{name}.srt"
        srt_path.write_text("\n".join(captions), encoding="utf-8")
        mp4_path = output_dir / f"{name}.mp4"
        # FFmpeg maps SRT to ASS using a default PlayResY of 288.
        style_scale = 288 / height
        styles = (
            "FontName=DejaVu Sans,"
            f"FontSize={round(spec['subtitle_font_size'] * style_scale)},"
            "PrimaryColour=&H00FFFFFF&,OutlineColour=&H000000&,"
            f"Outline=2,Shadow=1,Alignment=2,"
            f"MarginV={round(spec['subtitle_margin'] * style_scale)},Bold=1"
        )
        subtitle_filter = (
            f"subtitles=filename='{srt_path}':original_size={width}x{height}:"
            f"force_style='{styles}'"
        )
        checked_run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(base_video),
                "-i",
                str(base_audio),
                "-vf",
                subtitle_filter,
                "-map",
                "0:v:0",
                "-map",
                "1:a:0",
                "-t",
                f"{total_frames / FPS:.3f}",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "20",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-movflags",
                "+faststart",
                str(mp4_path),
            ]
        )
        print(f"Rendered {mp4_path} ({media_duration(mp4_path):.2f}s)")
        if server is not None:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check-copy", action="store_true")
    parser.add_argument("--output-dir", type=Path, default=Path("dist"))
    args = parser.parse_args()
    check_copy()
    if args.check_copy:
        return
    for command in ("ffmpeg", "ffprobe"):
        if shutil.which(command) is None:
            raise SystemExit(f"Required command not found: {command}")
    args.output_dir.mkdir(parents=True, exist_ok=True)
    for name, spec in PROMOS.items():
        render_promo(name, spec, args.output_dir)


if __name__ == "__main__":
    main()
