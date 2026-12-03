"""
FastAPI + SSE Local IPC Server for Android Chaquopy / Termux / Desktop llama.cpp runtime.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from database import PocketSQLiteStore
from gguf_engine import GGUFModelManager

DATA_DIR = Path(os.environ.get("POCKETLLM_DATA_DIR", "./data")).resolve()
store = PocketSQLiteStore(DATA_DIR / "pocketllm.db")
manager = GGUFModelManager(DATA_DIR / "models")

app = FastAPI(title="PocketLLM Local Inference Engine", version="1.0.0")


class LoadModelRequest(BaseModel):
    modelId: str
    modelName: str
    quant: str
    modelPath: str
    nGpuLayers: int = -1
    nCtx: int = 4096
    nBatch: int = 512
    nThreads: int = 4
    flashAttention: bool = True
    kvCacheType: str = "Q8_0"
    useMmap: bool = True
    useMlock: bool = False


class ChatRequest(BaseModel):
    conversationId: str
    messages: List[Dict[str, str]]
    temperature: float = 0.7
    topP: float = 0.9
    topK: int = 40
    minP: float = 0.05
    repeatPenalty: float = 1.1
    seed: int = -1
    maxTokens: int = 2048


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "hardware": manager.detect_android_hardware(),
        "loadedModel": manager.loaded_meta,
    }


@app.post("/models/load")
def load_model(req: LoadModelRequest) -> Dict[str, Any]:
    try:
        return manager.load_model(
            model_path=req.modelPath,
            model_id=req.modelId,
            model_name=req.modelName,
            quant=req.quant,
            n_gpu_layers=req.nGpuLayers,
            n_ctx=req.nCtx,
            n_batch=req.nBatch,
            n_threads=req.nThreads,
            flash_attn=req.flashAttention,
            kv_cache_type=req.kvCacheType,
            use_mmap=req.useMmap,
            use_mlock=req.useMlock,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/models/unload")
def unload_model() -> Dict[str, Any]:
    manager.unload_model()
    return {"ok": True}


@app.post("/v1/chat/abort")
def abort_chat() -> Dict[str, Any]:
    manager.abort_generation()
    return {"aborted": True}


@app.post("/v1/chat/completions")
async def stream_completions(req: ChatRequest) -> StreamingResponse:
    async def event_stream():
        try:
            async for chunk in manager.stream_chat(
                messages=req.messages,
                temperature=req.temperature,
                top_p=req.topP,
                top_k=req.topK,
                min_p=req.minP,
                repeat_penalty=req.repeatPenalty,
                seed=req.seed,
                max_tokens=req.maxTokens,
            ):
                payload = {
                    "choices": [{"delta": {"content": chunk["token"]}}],
                    "telemetry": chunk,
                }
                yield f"data: {json.dumps(payload)}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'error': str(exc)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
