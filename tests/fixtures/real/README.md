# Real landmark fixtures

Recordings from a real camera go here. They are replayed automatically by
`tests/unit/fixtures.test.ts`.

How to record one:

1. Open the app with `?debug=1` (or tap the 忍 logo five times).
2. Start the camera and get ready to perform the gesture that misbehaves.
3. Press **rec 5s** in the debug panel and perform the gesture.
4. A file `ninjutsu-landmarks-*.json` is downloaded. Copy it into this folder.
5. Optionally add an `"expect"` block so the test checks the outcome, e.g.

```json
"expect": { "seals": ["ram"], "poses": { "left": "two", "right": "two" } }
```

Any other seal held during the recording then fails the test.
