"""A local stand-in for the Groq API. It answers each agent from a script."""

import json
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class FakeGroq:
    """`answers` maps a schema name to a function: request body -> reply dict."""

    def __init__(self, answers):
        self.answers = answers
        self.requests = []
        self.always_invalid = lambda body: False
        self.invalid_replies = 0  # how many calls to fail before answering
        self.lock = threading.Lock()
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                with fake.lock:
                    fake.requests.append(body)
                reply = fake.reply(body)
                status = 200
                if fake.invalid_replies or fake.always_invalid(body):
                    fake.invalid_replies = max(0, fake.invalid_replies - 1)
                    error = {"message": "Failed to validate JSON", "code": "json_validate_failed"}
                    status, reply = 400, {"error": error}
                reply = json.dumps(reply).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(reply)))
                self.end_headers()
                self.wfile.write(reply)

            def log_message(self, *_):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()

    def names(self):
        return [self.name(body) for body in self.requests]

    @staticmethod
    def name(body):
        if body.get("tools"):
            searched = any(m["role"] == "tool" for m in body["messages"])
            return "TafsirFinding" if searched else "search_tafsir"
        return body["response_format"]["json_schema"]["name"]

    def reply(self, body):
        name = self.name(body)
        answer = json.dumps(self.answers[name](body))
        message = {"role": "assistant", "content": answer}
        if body.get("tools"):
            call = {"name": name, "arguments": answer}
            message = {
                "role": "assistant",
                "content": None,
                "tool_calls": [{"id": f"call_{name}", "type": "function", "function": call}],
            }
        return {
            "id": "fake",
            "object": "chat.completion",
            "created": 0,
            "model": body["model"],
            "choices": [{"index": 0, "message": message, "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
        }


def source_numbers(body):
    """The sources listed as [1], [2] in a chat prompt."""
    return [int(n) for n in re.findall(r"^\[(\d+)\](?!.*\(nearby\))", body["messages"][-1]["content"], re.M)]


def usage_numbers(body):
    """The usage numbers listed in a prompt."""
    return [int(n) for n in re.findall(r"^(\d+)\. \[\d+:\d+\]", body["messages"][-1]["content"], re.M)]


def good_answers():
    """Sensible answers for ummah in 12:45."""
    return {
        "Readings": lambda b: {
            "readings": [
                {"usage": n, "sense": "a span of time" if n == 1 else "a community", "clue": "context"}
                for n in usage_numbers(b)
            ]
        },
        "search_tafsir": lambda b: {"query": "remembered years later forgetfulness"},
        "TafsirFinding": lambda b: {
            "found": True,
            "says": "He remembered only years later.",
            "quote": "years later, he remembered after forgetfulness",
        },
        "Study": lambda b: {
            "here": "Here the word means a long time. The man remembered Yusuf only after years.",
            "link": "Both meanings share the idea of things gathered together.",
            "senses": [
                {"meaning": "A period of time", "explanation": "A stretch of years.", "usages": [1]},
                {
                    "meaning": "A community",
                    "explanation": "People joined by something shared.",
                    "usages": [n for n in usage_numbers(b) if n != 1],
                },
            ],
        },
        "Review": lambda b: {"approved": True, "problems": []},
        "AnswerReview": lambda b: {"approved": True, "problems": [], "wrong": []},
        "Translated": lambda b: {
            "paragraphs": [f"ترجمہ {n}" for n in re.findall(r"^(\d+)\. ", b["messages"][-1]["content"], re.M)]
        },
        "Plan": lambda b: {
            "language": "en",
            "question": "What do the Quran and hadith say about patience?",
            "about_islam": True,
            "overview": False,
            "person": "",
            "topics": ["patience and steadfastness", "patience at the first stroke of a calamity"],
            "use_quran": True,
            "use_hadith": True,
            "personal_ruling": False,
        },
        "Selection": lambda b: {"relevant": source_numbers(b)[:2]},
        "Answer": lambda b: {
            "enough": True,
            "paragraphs": [
                {"text": "Patience is praised, and God is with those who hold to it.",
                 "sources": source_numbers(b)[:2]},
                {"text": "It matters most when a hardship first arrives.",
                 "sources": source_numbers(b)[2:3]},
            ],
        },
    }


if __name__ == "__main__":  # python tests/fake_groq.py [seconds]: use the app without a key
    import sys
    import time

    fake = FakeGroq(good_answers())
    print(fake.url, flush=True)
    time.sleep(float(sys.argv[1]) if len(sys.argv) > 1 else 3600)
