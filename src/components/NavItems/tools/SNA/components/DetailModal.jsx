import React from "react";
import { createPortal } from "react-dom";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Modal from "@mui/material/Modal";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";

import { DataGrid, GridPagination } from "@mui/x-data-grid";
import dayjs from "dayjs";

import { isUrlList } from "../utils/snaUtils";
import { detailsFormat } from "./DataUpload/DataUploadConstants";

const style = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  bgcolor: "background.paper",
  boxShadow: 24,
  p: 4,
  maxWidth: "95vw",
  maxHeight: "90vh",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
};

// The pagination is rendered (via a portal) outside the scrollable area so it
// stays visible and does not move when the table is scrolled or changes page
const PaginationPortal = ({ container }) =>
  container
    ? createPortal(<GridPagination showFirstButton showLastButton />, container)
    : null;

const DetailModal = ({
  detailContent,
  detailSource,
  openDetailModal,
  setOpenDetailModal,
  detailSearchFilter,
  setDetailSearchFilter,
  keyword,
}) => {
  const [paginationContainer, setPaginationContainer] = React.useState(null);

  // Rows do not all have the same properties (tweets and Community Notes)
  const columnKeys = React.useMemo(() => {
    const keys = new Set();
    (detailContent || []).forEach((row) =>
      Object.keys(row).forEach((key) => keys.add(key)),
    );
    return [...keys];
  }, [detailContent]);

  const handleClose = () => {
    setOpenDetailModal(false);
    setDetailSearchFilter("");
  };
  const format = detailsFormat[detailSource];

  // Value used for sorting / filtering / searching: arrays and booleans are
  // turned into strings so the DataGrid column options work on them
  const toDisplayValue = (val) => {
    if (val === null || val === undefined) return "";
    if (Array.isArray(val)) return val.join(", ");
    if (typeof val === "boolean") return String(val);
    if (typeof val === "object") return JSON.stringify(val);
    return val;
  };

  const isDateValue = (val) =>
    typeof val === "string" && val.length >= 8 && dayjs(val).isValid();

  const columns =
    detailContent && detailContent.length > 0
      ? columnKeys.map((x) => {
          // Detect the column type from the first non-empty value
          const sample = detailContent.find(
            (row) =>
              row[x] !== undefined &&
              row[x] !== null &&
              row[x] !== "" &&
              !(Array.isArray(row[x]) && row[x].length === 0),
          )?.[x];

          if (isDateValue(sample)) {
            return {
              field: x,
              headerName: x,
              width: 190,
              valueGetter: (value) => toDisplayValue(value),
              sortComparator: (a, b) =>
                (dayjs(a).valueOf() || 0) - (dayjs(b).valueOf() || 0),
            };
          }

          if (typeof sample === "number") {
            return {
              field: x,
              headerName: x,
              type: "number",
              width: 110,
              valueGetter: (value) =>
                typeof value === "number" ? value : Number(value) || 0,
            };
          }

          let size = 90;
          // Test if current header is part of format columns and get size
          if (format && format.column) {
            const matchingColumn = format.column.find(
              (column) =>
                column.headers &&
                column.headers.includes(x.toLowerCase().replace(/\s/g, "")),
            );
            if (matchingColumn) {
              size = matchingColumn.size;
            }
          }
          return {
            field: x,
            headerName: x,
            width: size,
            valueGetter: (value) => toDisplayValue(value),
            renderCell: (params) => {
              // Lists of URLs (imageLinks, videos, links): one clickable link per URL
              const rawValue = params.row[params.field];
              if (isUrlList(rawValue)) {
                return (
                  <Stack>
                    {rawValue.map((url, index) => (
                      <Link
                        key={`${url}-${index}`}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        sx={{ wordBreak: "break-all" }}
                      >
                        {url}
                      </Link>
                    ))}
                  </Stack>
                );
              }
              const val = params.value;
              if (typeof val === "string" && val.startsWith("http")) {
                return (
                  <Link
                    href={val}
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{ wordBreak: "break-all" }}
                  >
                    {val}
                  </Link>
                );
              }
              return val;
            },
          };
        })
      : [];

  const lowerCaseFilter = detailSearchFilter.toLowerCase();
  const rows =
    detailSearchFilter.length > 0
      ? detailContent.filter((x) =>
          Object.values(x)
            .flat()
            .toString()
            .toLowerCase()
            .includes(lowerCaseFilter),
        )
      : detailContent;

  const totalWidth = columns.reduce((sum, col) => sum + (col.width || 90), 0);

  return (
    <>
      <Modal
        open={openDetailModal}
        onClose={handleClose}
        // The DataGrid column menu / filter panel are rendered in a portal
        // outside the modal: without this the focus trap breaks them
        disableEnforceFocus
      >
        <Box sx={style}>
          <Stack direction="column" sx={{ flex: 1, minHeight: 0, gap: 2 }}>
            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              sx={{ flexShrink: 0 }}
            >
              <Typography sx={{ padding: 1 }}>
                {keyword("detailModal_search")}
              </Typography>
              <TextField
                id="detailModalSearchField"
                variant="outlined"
                sx={{ width: "400px" }}
                value={detailSearchFilter}
                onChange={(e) => setDetailSearchFilter(e.target.value)}
              />
            </Stack>
            <Box
              sx={{
                overflow: "auto",
                flex: 1,
                minHeight: 0,
                "&::-webkit-scrollbar": { width: "8px", height: "8px" },
                "&::-webkit-scrollbar-thumb": {
                  backgroundColor: "rgba(0,0,0,0.3)",
                  borderRadius: "4px",
                },
              }}
            >
              <DataGrid
                autoHeight
                disableColumnVirtualization
                rows={rows}
                columns={columns}
                getRowHeight={() => "auto"}
                slots={{ footer: PaginationPortal }}
                slotProps={{ footer: { container: paginationContainer } }}
                sx={{
                  // explictly tells the datagrid to take the width it needs, the container handle the overflow
                  width: `${totalWidth}px`,
                  maxWidth: "none",
                  // hide the horizontal scrollbar
                  "& .MuiDataGrid-scrollbar--horizontal": { display: "none" },
                  // The grid is as tall as its rows (autoHeight) and the Box around it scrolls.
                  // The header is sticky but sticks to its closest scrolling ancestor: the grid
                  // containers must not clip (overflow) for it to follow the Box scroll.
                  // !important: the DataGrid sets overflow-x/y: hidden inline on its virtualScroller
                  "&.MuiDataGrid-root, & .MuiDataGrid-main, & .MuiDataGrid-virtualScroller":
                    { overflow: "visible !important" },
                }}
              />
            </Box>
            <Box
              ref={setPaginationContainer}
              sx={{
                flexShrink: 0,
                display: "flex",
                justifyContent: "flex-end",
              }}
            />
            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              justifyContent="flex-end"
              sx={{ flexShrink: 0 }}
            >
              <Button variant="outlined" onClick={handleClose}>
                {keyword("closeDetailModal_button_text")}
              </Button>
            </Stack>
          </Stack>
        </Box>
      </Modal>
    </>
  );
};

export default DetailModal;
