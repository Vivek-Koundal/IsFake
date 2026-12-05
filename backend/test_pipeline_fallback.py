import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from pipeline import _call_json, analyze_submission


class HeuristicFallbackTests(unittest.TestCase):
    def test_json_call_accepts_a_valid_object_wrapped_in_fence(self):
        response = SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(content='```json\n{"category":"Needs Context"}\n```')
                )
            ],
            usage=None,
        )
        client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(create=lambda **kwargs: response)
            )
        )
        metrics = {"model_calls": 0, "input_tokens": 0, "output_tokens": 0}

        with patch("pipeline._get_client", return_value=client):
            result = _call_json("test-model", "system", "user", 100, metrics)

        self.assertEqual(result, {"category": "Needs Context"})
        self.assertEqual(metrics["model_calls"], 1)

    def test_model_parse_failure_does_not_report_certainty_and_keeps_retrieved_sources(self):
        def extract_claim(text, language, metrics):
            metrics["model_calls"] = 1
            return [text], "Test claim extraction."

        evidence = [
            {
                "publisher": "reuters.com",
                "content": "The bridge opened in 2024.",
                "url": "https://reuters.com/world/example",
                "source_type": "Trusted-source article",
            }
        ]

        with (
            patch.dict(
                os.environ,
                {
                    "FACT_CHECK_API": "test-key",
                    "TAVILY_API_KEY": "test-key",
                    "ENABLE_VERIFIER": "false",
                },
            ),
            patch("pipeline._get_client", return_value=object()),
            patch("pipeline._extract_quotes", side_effect=extract_claim),
            patch("pipeline._lookup_fact_checks", return_value=([], "No review found.")),
            patch("pipeline._retrieve_evidence", return_value=(evidence, "1 trusted-source result retrieved.")),
            patch("pipeline._call_json", side_effect=json.JSONDecodeError("Invalid JSON", "", 0)),
        ):
            result = analyze_submission(
                "The bridge opened in 2024 after a full year of renovation and welcomed visitors at the end of May.",
                "en",
                cache_get=lambda quote: None,
                cache_set=lambda quote, value: None,
                input_step={"stage": "Input", "status": "completed", "detail": "Test input.", "duration_ms": 0},
            )

        self.assertIsNone(result["analysis"]["certainty"])
        self.assertEqual(result["analysis"]["source"], "Heuristic fallback")
        self.assertEqual(
            result["analysis"]["claims"][0]["sources"],
            [
                {
                    "publisher": "reuters.com",
                    "source_type": "Trusted-source article",
                    "snippet": "The bridge opened in 2024.",
                    "url": "https://reuters.com/world/example",
                }
            ],
        )
        self.assertIn("could not evaluate the retrieved evidence", result["analysis"]["summary"])
        self.assertEqual(
            sum("JSONDecodeError" in note for note in result["analysis"]["uncertainty_notes"]),
            1,
        )


if __name__ == "__main__":
    unittest.main()
