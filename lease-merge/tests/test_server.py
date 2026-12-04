import importlib.util
from pathlib import Path
import io
import unittest
from zipfile import ZipFile

spec = importlib.util.spec_from_file_location('converter', Path(__file__).parents[1] / 'server/server.py')
converter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(converter)


def archive(extra=None):
    buf = io.BytesIO()
    with ZipFile(buf, 'w') as z:
        z.writestr('word/document.xml', '<document/>')
        z.writestr('[Content_Types].xml', '<Types/>')
        for key, value in (extra or {}).items():
            z.writestr(key, value)
    return buf.getvalue()


class ConverterTests(unittest.TestCase):
    def test_valid_archive(self):
        converter.validate_docx(archive())

    def test_bad_input(self):
        with self.assertRaises(ValueError):
            converter.validate_docx(b'not a docx')

    def test_traversal(self):
        with self.assertRaises(ValueError):
            converter.validate_docx(archive({'../outside': 'bad'}))

    def test_active_content(self):
        with self.assertRaises(ValueError):
            converter.validate_docx(archive({'word/vbaProject.bin': 'bad'}))

    def test_external_resources(self):
        with self.assertRaises(ValueError):
            converter.validate_docx(archive({'word/_rels/document.xml.rels':
                '<Relationships><Relationship TargetMode="External" Type="image" Target="http://example.test/private"/></Relationships>'}))


if __name__ == '__main__':
    unittest.main()
