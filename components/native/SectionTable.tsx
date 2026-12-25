// A content section's data table, rendered inside the layout kit's scroller
// so wide tables stay inside the reading track on narrow screens.
import type { PageTable } from "../../lib/content";
import { inline } from "../Layout";

export default function SectionTable({ table }: { table: PageTable }) {
  return (
    <div className="ss-scroll">
      <table>
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            <th scope="col">{table.columns[0]}</th>
            {table.columns.slice(1).map((column) => (
              <th scope="col" key={column}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => (
            <tr key={row.cells[0] ?? index}>
              <th scope="row">{inline(row.cells[0] ?? "")}</th>
              {table.columns.slice(1).map((_, cellIndex) => (
                <td key={cellIndex}>{row.cells[cellIndex + 1] ? inline(row.cells[cellIndex + 1]) : "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
