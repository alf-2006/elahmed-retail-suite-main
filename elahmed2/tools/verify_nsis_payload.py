"""Verify the installed app against Cargo output, allowing only Tauri's NSIS marker."""
from hashlib import sha256
from pathlib import Path
import sys

UNKNOWN = b'__TAURI_BUNDLE_TYPE_VAR_UNK'
NSIS = b'__TAURI_BUNDLE_TYPE_VAR_NSS'

def verify(original: bytes, installed: bytes) -> str:
    if original == installed:
        return 'identical payload'
    if len(original) == len(installed):
        # Only one exact Tauri marker replacement is permitted; no masked sections.
        i = original.find(UNKNOWN)
        while i != -1:
            if (installed[i:i + len(NSIS)] == NSIS and original[:i] == installed[:i]
                    and original[i + len(UNKNOWN):] == installed[i + len(NSIS):]):
                return f'only difference: UNK -> NSS marker at byte {i}'
            i = original.find(UNKNOWN, i + 1)
    raise ValueError('installed executable differs beyond the single documented NSIS marker')

if __name__ == '__main__':
    a, b = (Path(p).read_bytes() for p in sys.argv[1:3])
    print('Cargo SHA256:', sha256(a).hexdigest(), 'installed SHA256:', sha256(b).hexdigest())
    print(verify(a, b))
