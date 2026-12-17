import React from "react";

import { useColorScheme } from "@mui/material";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import { Cell, Pie, PieChart, Tooltip } from "recharts";

// Slices are mutually exclusive and cover the whole corpus.
// Colors: categorical slots 1 and 2 of the data-viz palette for the two slices of
// interest, a neutral gray for the tweets without Community Note (context)
const SLICES = [
  {
    key: "published",
    labelKey: "snaTools_communityNotesAnalysisPublished",
    colors: { light: "#257de0", dark: "#338ced" },
  },
  {
    key: "notPublished",
    labelKey: "snaTools_communityNotesAnalysisNotPublished",
    colors: { light: "#f47230", dark: "#e76624" },
  },
  {
    key: "noNote",
    labelKey: "snaTools_communityNotesAnalysisNoNote",
    colors: { light: "#c4c4c4", dark: "#6b6b6b" },
  },
];

const getSliceKey = (entry) => {
  if (entry.hasCommunityNotes !== true) return "noNote";
  // isCommunityNotesVisible: whether the text of the note is available (published)
  return entry.isCommunityNotesVisible === true ? "published" : "notPublished";
};

/**
 * Splits the corpus between tweets without Community Note, with a note that is not
 * published and with a published note.
 * @returns {Array<{key: string, count: number, entries: Array}>} empty when there is no tweet
 */
export const generateCommunityNotesAnalysisData = (selectedContent) => {
  if (!selectedContent || selectedContent.length === 0) return [];

  const entriesByKey = Object.fromEntries(SLICES.map(({ key }) => [key, []]));
  selectedContent.forEach((entry) =>
    entriesByKey[getSliceKey(entry)].push(entry),
  );

  return SLICES.map(({ key }) => ({
    key,
    count: entriesByKey[key].length,
    entries: entriesByKey[key],
  }));
};

const percent = (count, total) =>
  total > 0 ? `${((count / total) * 100).toFixed(1)}%` : "0%";

const SliceTooltip = ({ active, payload, total }) => {
  if (!active || !payload?.length) return null;
  const { label, count } = payload[0].payload;
  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        color: "text.primary",
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
        p: 1,
      }}
    >
      <Typography variant="body2" fontWeight="bold">
        {label}
      </Typography>
      <Typography variant="body2">
        {`${count} / ${total} (${percent(count, total)})`}
      </Typography>
    </Box>
  );
};

export const CommunityNotesPieChart = ({
  result,
  keyword,
  setDetailContent,
  setOpenDetailModal,
}) => {
  const { systemMode, mode } = useColorScheme();
  const colorMode = (systemMode || mode) === "dark" ? "dark" : "light";

  if (!result || result.length === 0) return null;

  const total = result.reduce((sum, slice) => sum + slice.count, 0);
  const data = SLICES.map(({ key, labelKey, colors }) => {
    const slice = result.find((s) => s.key === key);
    return {
      key,
      label: keyword(labelKey),
      color: colors[colorMode],
      count: slice?.count ?? 0,
      entries: slice?.entries ?? [],
    };
  });
  const withNote = data
    .filter(({ key }) => key !== "noNote")
    .reduce((sum, { count }) => sum + count, 0);
  const published = data.find(({ key }) => key === "published").count;

  const showEntries = (entries) => {
    if (entries.length === 0) return;
    setDetailContent(entries);
    setOpenDetailModal(true);
  };

  return (
    <Stack direction="column" spacing={2} sx={{ width: "100%" }}>
      <Stack
        direction="row"
        spacing={4}
        alignItems="center"
        sx={{ flexWrap: "wrap" }}
      >
        <PieChart width={360} height={360}>
          <Pie
            data={data.filter(({ count }) => count > 0)}
            dataKey="count"
            nameKey="label"
            innerRadius={0}
            outerRadius={150}
            startAngle={90}
            endAngle={-270}
            // 2px gap between slices, in the surface color
            stroke={colorMode === "dark" ? "#191919" : "#ffffff"}
            strokeWidth={2}
            isAnimationActive={false}
            onClick={(slice) => showEntries(slice.entries)}
            style={{ cursor: "pointer" }}
          >
            {data
              .filter(({ count }) => count > 0)
              .map((slice) => (
                <Cell key={slice.key} fill={slice.color} />
              ))}
          </Pie>
          <Tooltip content={<SliceTooltip total={total} />} />
        </PieChart>
        {/* The legend lists the figures too, so the chart is not read by color alone */}
        <Stack direction="column" spacing={1}>
          {data.map((slice) => (
            <Stack
              key={slice.key}
              direction="row"
              spacing={1}
              alignItems="center"
              onClick={() => showEntries(slice.entries)}
              sx={{ cursor: slice.count > 0 ? "pointer" : "default" }}
              data-testid={`sna-community-notes-legend-${slice.key}`}
            >
              <Box
                sx={{
                  width: 12,
                  height: 12,
                  borderRadius: "2px",
                  bgcolor: slice.color,
                  flexShrink: 0,
                }}
              />
              <Typography variant="body2">
                {`${slice.label}: ${slice.count} (${percent(slice.count, total)})`}
              </Typography>
            </Stack>
          ))}
        </Stack>
      </Stack>
    </Stack>
  );
};
