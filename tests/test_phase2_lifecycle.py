import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from src import intelligence_manager
from src.database import create_database
from src.device_manager import get_device, register_device, update_device_status
from src.event_logger import list_events
from src.monitoring_manager import record_telemetry


class TelemetryLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.old_db = os.environ.get("IOT_SECURITY_DB")
        os.environ["IOT_SECURITY_DB"] = str(
            Path(self.temp_dir.name) / "lifecycle_test.db"
        )
        create_database()

    def tearDown(self):
        if self.old_db is None:
            os.environ.pop("IOT_SECURITY_DB", None)
        else:
            os.environ["IOT_SECURITY_DB"] = self.old_db
        self.temp_dir.cleanup()

    def send_telemetry(self, uid):
        payload = {"temperature_c": 25.0, "humidity_percent": 45.0}
        with patch.object(
            intelligence_manager,
            "assess_telemetry",
            return_value=None,
        ):
            return record_telemetry(
                uid, f"iot/{uid}/telemetry", payload,
                len(json.dumps(payload).encode("utf-8")),
            )

    def test_registered_and_inactive_devices_become_active(self):
        for uid, initial_status in (
            ("registered-device", "registered"),
            ("inactive-device", "inactive"),
        ):
            register_device(uid, uid, communication_type="mqtt")
            if initial_status == "inactive":
                update_device_status(uid, "inactive")

            self.send_telemetry(uid)
            self.assertEqual(get_device(uid)["status"], "active")

            events = list_events(limit=20, device_uid=uid)
            changes = [
                event for event in events
                if event["event_type"] == "device.status_changed"
            ]
            self.assertTrue(changes)
            self.assertEqual(changes[0]["details"]["new_status"], "active")
            self.assertEqual(
                changes[0]["details"]["reason"],
                "valid_telemetry_received",
            )

    def test_isolated_and_recovering_devices_are_not_auto_activated(self):
        for uid, final_status in (
            ("isolated-device", "isolated"),
            ("recovering-device", "recovering"),
        ):
            register_device(uid, uid, communication_type="mqtt")
            update_device_status(uid, "active")
            update_device_status(uid, "isolated")
            if final_status == "recovering":
                update_device_status(uid, "recovering")

            self.send_telemetry(uid)
            self.assertEqual(get_device(uid)["status"], final_status)


if __name__ == "__main__":
    unittest.main()
