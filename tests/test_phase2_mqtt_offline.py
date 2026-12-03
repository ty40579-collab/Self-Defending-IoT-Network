"""Offline collector-to-database-to-API integration checks."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from src.database import create_database
from src.device_manager import register_device
from src.monitoring_manager import get_device_monitoring, get_monitoring_summary
from src.mqtt_collector import MQTTCollector


class OfflineTelemetryFlowTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.old_db = os.environ.get("IOT_SECURITY_DB")
        os.environ["IOT_SECURITY_DB"] = str(
            Path(self.temp_dir.name) / "offline-flow.db"
        )
        create_database()
        register_device(
            "offline-flow-sensor",
            "Offline Flow Sensor",
            communication_type="mqtt",
        )

    def tearDown(self):
        if self.old_db is None:
            os.environ.pop("IOT_SECURITY_DB", None)
        else:
            os.environ["IOT_SECURITY_DB"] = self.old_db
        self.temp_dir.cleanup()

    def test_valid_fixture_reaches_database_and_monitoring_api(self):
        collector = MQTTCollector(port=18884)
        payload = {
            "temperature_c": 24.5,
            "humidity_percent": 51.2,
            "sequence": 7,
        }

        with patch(
            "src.intelligence_manager.assess_telemetry",
            return_value=None,
        ):
            accepted = collector.process_message(
                "iot/offline-flow-sensor/telemetry",
                json.dumps(payload).encode("utf-8"),
            )

        self.assertTrue(accepted)
        self.assertEqual(get_monitoring_summary()["total_messages"], 1)
        detail = get_device_monitoring("offline-flow-sensor")
        self.assertEqual(detail["messages"][0]["payload"], payload)

        import app as app_module

        response = app_module.app.test_client().get("/api/monitoring/summary")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["total_messages"], 1)


if __name__ == "__main__":
    unittest.main()
