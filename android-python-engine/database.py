"""
PocketLLM Persistent SQLite3 + FTS5 Database Layer for Android / Desktop Python Engine.
Stores chat threads, branched message trees, local GGUF manifests, GPU presets, and benchmarks
in persistent internal app storage (context.filesDir on Android).
"""
from __future__ import annotations

import json
import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional


class PocketSQLiteStore:
    def __init__(self, db_path: str | Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL;")
        self.conn.execute("PRAGMA foreign_keys=ON;")
        self._init_schema()

    def _init_schema(self) -> None:
        self.conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                folder TEXT NOT NULL DEFAULT 'General',
                pinned INTEGER NOT NULL DEFAULT 0,
                model_id TEXT,
                system_prompt TEXT NOT NULL DEFAULT '',
                params_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL,
                parent_id TEXT,
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
                content TEXT NOT NULL,
                thinking_content TEXT,
                thinking_ms INTEGER NOT NULL DEFAULT 0,
                attachments_json TEXT NOT NULL DEFAULT '[]',
                tokens_prompt INTEGER NOT NULL DEFAULT 0,
                tokens_generated INTEGER NOT NULL DEFAULT 0,
                tok_per_sec REAL NOT NULL DEFAULT 0.0,
                prefill_tok_per_sec REAL NOT NULL DEFAULT 0.0,
                ttft_ms INTEGER NOT NULL DEFAULT 0,
                model_name TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_messages_conv_parent
                ON messages(conversation_id, parent_id, created_at);

            CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
                message_id UNINDEXED,
                conversation_id UNINDEXED,
                content
            );

            CREATE VIRTUAL TABLE IF NOT EXISTS conversations_fts USING fts5(
                conversation_id UNINDEXED,
                title
            );

            CREATE TABLE IF NOT EXISTS local_models (
                model_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                repo_id TEXT NOT NULL,
                tier INTEGER NOT NULL,
                quant TEXT NOT NULL,
                filename TEXT NOT NULL,
                local_path TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                sha256 TEXT NOT NULL,
                verified INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS gpu_settings (
                id INTEGER PRIMARY KEY CHECK(id = 1),
                settings_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS benchmarks (
                id TEXT PRIMARY KEY,
                model_id TEXT NOT NULL,
                model_name TEXT NOT NULL,
                quant TEXT NOT NULL,
                backend TEXT NOT NULL,
                n_gpu_layers INTEGER NOT NULL,
                kv_cache_type TEXT NOT NULL,
                flash_attention INTEGER NOT NULL,
                prompt_tok_per_sec REAL NOT NULL,
                decode_tok_per_sec REAL NOT NULL,
                ttft_ms INTEGER NOT NULL,
                peak_ram_mb INTEGER NOT NULL,
                end_temp_c REAL NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )
        self.conn.commit()

    def now_iso(self) -> str:
        return datetime.now(timezone.utc).isoformat()

    def create_conversation(
        self,
        title: str = "New Offline Chat",
        system_prompt: str = "",
        params: Optional[Dict[str, Any]] = None,
        model_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        conv_id = f"conv-{uuid.uuid4().hex[:8]}"
        now = self.now_iso()
        params_data = params or {
            "temperature": 0.7,
            "topP": 0.9,
            "topK": 40,
            "minP": 0.05,
            "repeatPenalty": 1.1,
            "contextLength": 4096,
            "seed": -1,
        }
        with self.conn:
            self.conn.execute(
                """
                INSERT INTO conversations (id, title, folder, pinned, model_id, system_prompt, params_json, created_at, updated_at)
                VALUES (?, ?, 'General', 0, ?, ?, ?, ?, ?)
                """,
                (conv_id, title, model_id, system_prompt, json.dumps(params_data), now, now),
            )
            self.conn.execute(
                "INSERT INTO conversations_fts (conversation_id, title) VALUES (?, ?)",
                (conv_id, title),
            )
        return self.get_conversation(conv_id)  # type: ignore[return-value]

    def get_conversation(self, conv_id: str) -> Optional[Dict[str, Any]]:
        row = self.conn.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,)).fetchone()
        if not row:
            return None
        return {
            "id": row["id"],
            "title": row["title"],
            "folder": row["folder"],
            "pinned": bool(row["pinned"]),
            "modelId": row["model_id"],
            "systemPrompt": row["system_prompt"],
            "params": json.loads(row["params_json"]),
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        }

    def search_conversations(self, query: str = "") -> List[Dict[str, Any]]:
        clean = query.strip()
        if clean:
            tokens = [f'"{tok}"*' for tok in clean.replace('"', " ").split() if tok]
            if not tokens:
                return []
            fts_expr = " AND ".join(tokens)
            rows = self.conn.execute(
                """
                SELECT DISTINCT c.* FROM conversations c
                WHERE c.id IN (
                    SELECT conversation_id FROM conversations_fts WHERE conversations_fts MATCH ?
                    UNION
                    SELECT conversation_id FROM messages_fts WHERE messages_fts MATCH ?
                )
                ORDER BY c.pinned DESC, c.updated_at DESC
                """,
                (fts_expr, fts_expr),
            ).fetchall()
        else:
            rows = self.conn.execute(
                "SELECT * FROM conversations ORDER BY pinned DESC, updated_at DESC"
            ).fetchall()
        return [
            {
                "id": r["id"],
                "title": r["title"],
                "folder": r["folder"],
                "pinned": bool(r["pinned"]),
                "modelId": r["model_id"],
                "systemPrompt": r["system_prompt"],
                "params": json.loads(r["params_json"]),
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
            }
            for r in rows
        ]

    def insert_message(
        self,
        conversation_id: str,
        parent_id: Optional[str],
        role: str,
        content: str,
        thinking_content: Optional[str] = None,
        thinking_ms: int = 0,
        tokens_prompt: int = 0,
        tokens_generated: int = 0,
        tok_per_sec: float = 0.0,
        prefill_tok_per_sec: float = 0.0,
        ttft_ms: int = 0,
        model_name: Optional[str] = None,
        attachments: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        msg_id = f"msg-{uuid.uuid4().hex[:10]}"
        now = self.now_iso()
        with self.conn:
            self.conn.execute(
                """
                INSERT INTO messages (
                    id, conversation_id, parent_id, role, content, thinking_content,
                    thinking_ms, attachments_json, tokens_prompt, tokens_generated,
                    tok_per_sec, prefill_tok_per_sec, ttft_ms, model_name, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    msg_id,
                    conversation_id,
                    parent_id,
                    role,
                    content,
                    thinking_content,
                    thinking_ms,
                    json.dumps(attachments or []),
                    tokens_prompt,
                    tokens_generated,
                    tok_per_sec,
                    prefill_tok_per_sec,
                    ttft_ms,
                    model_name,
                    now,
                ),
            )
            self.conn.execute(
                "INSERT INTO messages_fts (message_id, conversation_id, content) VALUES (?, ?, ?)",
                (msg_id, conversation_id, content),
            )
            self.conn.execute(
                "UPDATE conversations SET updated_at = ? WHERE id = ?",
                (now, conversation_id),
            )
        return {
            "id": msg_id,
            "conversationId": conversation_id,
            "parentId": parent_id,
            "role": role,
            "content": content,
            "thinkingContent": thinking_content,
            "thinkingMs": thinking_ms,
            "tokensPrompt": tokens_prompt,
            "tokensGenerated": tokens_generated,
            "tokPerSec": tok_per_sec,
            "prefillTokPerSec": prefill_tok_per_sec,
            "ttftMs": ttft_ms,
            "modelName": model_name,
            "createdAt": now,
        }

    def get_branch_messages(
        self, conversation_id: str, branch_selection: Optional[Dict[str, int]] = None
    ) -> List[Dict[str, Any]]:
        rows = self.conn.execute(
            "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
            (conversation_id,),
        ).fetchall()
        by_parent: Dict[str, List[sqlite3.Row]] = {}
        for row in rows:
            key = row["parent_id"] or "root"
            by_parent.setdefault(key, []).append(row)

        selection = branch_selection or {}
        thread: List[Dict[str, Any]] = []
        cursor = "root"
        while cursor in by_parent and by_parent[cursor]:
            siblings = by_parent[cursor]
            idx = selection.get(cursor, len(siblings) - 1)
            if idx < 0 or idx >= len(siblings):
                idx = len(siblings) - 1
            chosen = siblings[idx]
            thread.append(
                {
                    "id": chosen["id"],
                    "conversationId": chosen["conversation_id"],
                    "parentId": chosen["parent_id"],
                    "role": chosen["role"],
                    "content": chosen["content"],
                    "thinkingContent": chosen["thinking_content"],
                    "thinkingMs": chosen["thinking_ms"],
                    "branchIndex": idx,
                    "siblingCount": len(siblings),
                    "siblingIds": [s["id"] for s in siblings],
                    "attachments": json.loads(chosen["attachments_json"]),
                    "tokensPrompt": chosen["tokens_prompt"],
                    "tokensGenerated": chosen["tokens_generated"],
                    "tokPerSec": chosen["tok_per_sec"],
                    "prefillTokPerSec": chosen["prefill_tok_per_sec"],
                    "ttftMs": chosen["ttft_ms"],
                    "modelName": chosen["model_name"],
                    "createdAt": chosen["created_at"],
                }
            )
            cursor = chosen["id"]
        return thread

    def register_local_model(
        self,
        model_id: str,
        name: str,
        repo_id: str,
        tier: int,
        quant: str,
        filename: str,
        local_path: str,
        size_bytes: int,
        sha256: str,
        verified: bool,
    ) -> None:
        with self.conn:
            self.conn.execute(
                """
                INSERT INTO local_models (
                    model_id, name, repo_id, tier, quant, filename, local_path,
                    size_bytes, sha256, verified, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(model_id) DO UPDATE SET
                    quant = excluded.quant,
                    local_path = excluded.local_path,
                    size_bytes = excluded.size_bytes,
                    sha256 = excluded.sha256,
                    verified = excluded.verified
                """,
                (
                    model_id,
                    name,
                    repo_id,
                    tier,
                    quant,
                    filename,
                    local_path,
                    size_bytes,
                    sha256,
                    1 if verified else 0,
                    self.now_iso(),
                ),
            )

    def save_gpu_settings(self, settings: Dict[str, Any]) -> None:
        with self.conn:
            self.conn.execute(
                """
                INSERT INTO gpu_settings (id, settings_json, updated_at)
                VALUES (1, ?, ?)
                ON CONFLICT(id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at
                """,
                (json.dumps(settings), self.now_iso()),
            )

    def get_gpu_settings(self) -> Optional[Dict[str, Any]]:
        row = self.conn.execute("SELECT settings_json FROM gpu_settings WHERE id = 1").fetchone()
        return json.loads(row["settings_json"]) if row else None
