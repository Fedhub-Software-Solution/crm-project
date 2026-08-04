import { useMemo } from 'react';
import {
  MaterialReactTable,
  useMaterialReactTable,
  type MRT_ColumnDef,
  type MRT_RowData,
  type MRT_TableOptions,
} from 'material-react-table';

export type { MRT_ColumnDef };

export interface DataTableProps<TData extends MRT_RowData> {
  columns: MRT_ColumnDef<TData>[];
  data: TData[];
  isLoading?: boolean;
  enableRowSelection?: boolean;
  getRowId?: (row: TData) => string;
  /** Extra MRT options merged last (page-specific overrides). */
  tableOptions?: Partial<MRT_TableOptions<TData>>;
}

/**
 * Shared Material React Table wrapper used by all list pages.
 * Keeps selection, styling, and defaults in one place.
 */
export default function DataTable<TData extends MRT_RowData>({
  columns,
  data,
  isLoading = false,
  enableRowSelection = true,
  getRowId,
  tableOptions,
}: DataTableProps<TData>) {
  const memoColumns = useMemo(() => columns, [columns]);
  const memoData = useMemo(() => data, [data]);

  const table = useMaterialReactTable({
    columns: memoColumns,
    data: memoData,
    getRowId,
    enableRowSelection,
    enableColumnActions: false,
    enableColumnFilters: false,
    enableDensityToggle: false,
    enableFullScreenToggle: false,
    enableHiding: false,
    enableTopToolbar: false,
    enableBottomToolbar: memoData.length > 10,
    enablePagination: memoData.length > 10,
    initialState: {
      density: 'compact',
      pagination: { pageSize: 10, pageIndex: 0 },
    },
    state: {
      isLoading,
      showProgressBars: isLoading,
    },
    muiTablePaperProps: {
      elevation: 0,
      className: 'mrt-paper',
      sx: {
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius)',
        boxShadow: 'var(--shadow)',
        background: 'var(--surface)',
        overflow: 'visible',
      },
    },
    muiTableContainerProps: {
      sx: {
        overflowX: 'auto',
        overflowY: 'visible',
      },
    },
    muiTableHeadCellProps: {
      sx: {
        background: '#fafbfd',
        fontSize: 12,
        fontWeight: 600,
        color: 'var(--text-muted)',
        borderBottom: '1px solid var(--border)',
        fontFamily: 'var(--font)',
        py: 1.5,
      },
    },
    muiTableBodyCellProps: {
      sx: {
        fontSize: 13,
        color: 'var(--text)',
        borderBottom: '1px solid var(--border)',
        fontFamily: 'var(--font)',
        py: 1.25,
      },
    },
    muiTableBodyRowProps: {
      sx: {
        '&:hover td': { background: '#fafbfd' },
      },
    },
    muiCircularProgressProps: {
      color: 'primary',
      size: 28,
    },
    ...tableOptions,
  } as MRT_TableOptions<TData>);

  return <MaterialReactTable table={table} />;
}
