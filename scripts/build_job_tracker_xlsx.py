#!/usr/bin/env python3
"""Pure-Python OOXML (.xlsx) multi-sheet styled workbook builder for ApplyFlow job sweeps.

Zero external dependencies (uses only stdlib zipfile + xml.sax.saxutils).
Generates valid Excel 2007+ .xlsx workbooks with:
- Multiple tabs (e.g., Full-Time Roles, 6-Month Internships, YC Batches, Ready Queue)
- Styled dark header row, zebra striping, wrap text, frozen top row, auto-filter
- Auto-sized column widths
"""
import json
import pathlib
import sys
import zipfile
from xml.sax.saxutils import escape


def col_letter(idx: int) -> str:
    """1-indexed column number to Excel column letters (1 -> A, 27 -> AA)."""
    out = []
    while idx > 0:
        idx, rem = divmod(idx - 1, 26)
        out.append(chr(65 + rem))
    return "".join(reversed(out))


def build_styles_xml() -> str:
    return """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="10"/><color rgb="FF1F2937"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><u/><sz val="10"/><color rgb="FF1D4ED8"/><name val="Calibri"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF9C3"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>"""


def build_sheet_xml(headers: list[str], rows: list[list], widths: list[int] | None = None) -> str:
    ncols = len(headers)
    nrows = len(rows) + 1
    last_col = col_letter(ncols)

    # Compute column widths
    if not widths:
        widths = []
        for c in range(ncols):
            max_len = len(str(headers[c]))
            for r in rows:
                val = str(r[c]) if c < len(r) and r[c] is not None else ""
                max_len = max(max_len, min(len(val), 48))
            widths.append(max(12, min(max_len + 3, 52)))

    cols_xml = "".join(
        f'<col min="{i+1}" max="{i+1}" width="{w}" customWidth="1"/>'
        for i, w in enumerate(widths)
    )

    row_xml_parts = []
    # Header row
    h_cells = []
    for c_idx, h in enumerate(headers, 1):
        ref = f"{col_letter(c_idx)}1"
        h_cells.append(f'<c r="{ref}" t="inlineStr" s="1"><is><t>{escape(str(h))}</t></is></c>')
    row_xml_parts.append(f'<row r="1" ht="24" customHeight="1">{"".join(h_cells)}</row>')

    # Data rows
    for r_idx, row in enumerate(rows, 2):
        base_style = 2 if (r_idx % 2 == 1) else 0
        # Highlight duplicates/review hints lightly
        cells = []
        for c_idx in range(1, ncols + 1):
            val = row[c_idx - 1] if c_idx - 1 < len(row) else ""
            val_str = "" if val is None else str(val)
            ref = f"{col_letter(c_idx)}{r_idx}"
            if isinstance(val, (int, float)) and not isinstance(val, bool):
                cells.append(f'<c r="{ref}" s="{base_style}"><v>{val}</v></c>')
            else:
                st = 3 if val_str.startswith(("http://", "https://")) else base_style
                # Strip control chars invalid in XML 1.0
                clean = "".join(ch for ch in val_str if ch in "\t\n\r" or ord(ch) >= 32)
                cells.append(f'<c r="{ref}" t="inlineStr" s="{st}"><is><t>{escape(clean)}</t></is></c>')
        row_xml_parts.append(f'<row r="{r_idx}">{"".join(cells)}</row>')

    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>{cols_xml}</cols>
  <sheetData>{"".join(row_xml_parts)}</sheetData>
  <autoFilter ref="A1:{last_col}{nrows}"/>
</worksheet>"""


def write_xlsx(output_path: pathlib.Path, sheets: list[dict]) -> None:
    """sheets: list of {"name": str, "headers": list[str], "rows": list[list], "widths": optional list[int]}"""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output_path, "w", zipfile.ZIP_DEFLATED) as zf:
        # [Content_Types].xml
        overrides = [
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
        ]
        for idx in range(1, len(sheets) + 1):
            overrides.append(
                f'<Override PartName="/xl/worksheets/sheet{idx}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            )
        content_types = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            + "".join(overrides)
            + "</Types>"
        )
        zf.writestr("[Content_Types].xml", content_types)

        # _rels/.rels
        zf.writestr(
            "_rels/.rels",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            "</Relationships>",
        )

        # xl/workbook.xml & xl/_rels/workbook.xml.rels
        sheet_tags = []
        rel_tags = [
            '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        ]
        for idx, sh in enumerate(sheets, 1):
            # Excel sheet names <= 31 chars, no []:*?/\
            safe_name = "".join(c for c in sh["name"] if c not in r"[]:*?/\\")[:31]
            sheet_tags.append(f'<sheet name="{escape(safe_name)}" sheetId="{idx}" r:id="rId{idx}"/>')
            rel_tags.append(
                f'<Relationship Id="rId{idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{idx}.xml"/>'
            )
            zf.writestr(
                f"xl/worksheets/sheet{idx}.xml",
                build_sheet_xml(sh["headers"], sh["rows"], sh.get("widths")),
            )

        zf.writestr(
            "xl/workbook.xml",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            f'<sheets>{"".join(sheet_tags)}</sheets>'
            "</workbook>",
        )
        zf.writestr(
            "xl/_rels/workbook.xml.rels",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            + "".join(rel_tags)
            + "</Relationships>",
        )
        zf.writestr("xl/styles.xml", build_styles_xml())


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("Usage: build_job_tracker_xlsx.py <spec.json> <output.xlsx>")
        sys.exit(1)
    spec = json.loads(pathlib.Path(sys.argv[1]).read_text())
    out = pathlib.Path(sys.argv[2])
    write_xlsx(out, spec["sheets"])
    print(f"Wrote {out} ({len(spec['sheets'])} sheets)")
