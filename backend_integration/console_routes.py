"""Serve the integrated React console without replacing the legacy dashboard."""

from pathlib import Path

from flask import Blueprint, send_from_directory

console_bp = Blueprint("sdiot_console", __name__, url_prefix="/console")

CONSOLE_DIRECTORY = (
    Path(__file__).resolve().parents[1] / "static" / "console"
)


@console_bp.get("/")
def console_home():
    return send_from_directory(str(CONSOLE_DIRECTORY), "index.html")
