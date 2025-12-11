import base64
import os
from pathlib import Path
from typing import Optional
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from openai import OpenAI

load_dotenv()

ROOT_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = ROOT_DIR / "uploaded_image"
EDITED_DIR = ROOT_DIR / "edited_image"

for directory in (UPLOAD_DIR, EDITED_DIR):
    directory.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Image Edit App")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/edited_image", StaticFiles(directory=EDITED_DIR), name="edited_images")


def edit_image_based_on_prompt(original_image: Path, prompt: str) -> Path:
    """Edit an image using OpenAI based on a text prompt and save the result."""
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not set. Please configure it in your environment.")

    if not original_image.exists():
        raise FileNotFoundError(f"Original image not found: {original_image}")

    client = OpenAI(api_key=api_key)

    with original_image.open("rb") as file_handle:
        result = client.images.edit(
            model="gpt-image-1-mini",
            image=[file_handle],
            prompt=prompt,
        )

    image_base64: Optional[str] = result.data[0].b64_json if result.data else None
    if not image_base64:
        raise RuntimeError("No image data returned from OpenAI.")

    output_path = EDITED_DIR / f"{original_image.stem}_edited_{uuid4().hex}.png"
    image_bytes = base64.b64decode(image_base64)
    output_path.write_bytes(image_bytes)

    return output_path


@app.get("/health")
def health_check() -> dict:
    return {"status": "ok"}


@app.post("/api/edit-image")
async def edit_image(file: UploadFile = File(...), prompt: str = Form(...)) -> dict:
    if not prompt or not prompt.strip():
        raise HTTPException(status_code=400, detail="Prompt is required.")

    if not file or not file.filename:
        raise HTTPException(status_code=400, detail="Image file is required.")

    if file.content_type and not file.content_type.startswith("image"):
        raise HTTPException(status_code=400, detail="Uploaded file must be an image.")

    file_extension = Path(file.filename).suffix or ".png"
    upload_path = UPLOAD_DIR / f"{uuid4().hex}{file_extension}"

    try:
        contents = await file.read()
        upload_path.write_bytes(contents)
    except Exception as exc:  # pragma: no cover - best effort logging
        raise HTTPException(status_code=500, detail=f"Failed to save uploaded image: {exc}") from exc

    try:
        edited_path = edit_image_based_on_prompt(upload_path, prompt)
    except Exception as exc:  # pragma: no cover - propagate as HTTP error
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    edited_image_url = f"/edited_image/{edited_path.name}"
    edited_image_base64 = base64.b64encode(edited_path.read_bytes()).decode("utf-8")

    return {
        "edited_image_url": edited_image_url,
        "edited_image_base64": edited_image_base64,
        "message": "Image edited successfully",
    }
