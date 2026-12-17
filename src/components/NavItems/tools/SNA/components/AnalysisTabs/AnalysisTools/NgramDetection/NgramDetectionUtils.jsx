import React, { useMemo } from "react";

import Alert from "@mui/material/Alert";
import Checkbox from "@mui/material/Checkbox";
import FormGroup from "@mui/material/FormGroup";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import VisibilityIcon from "@mui/icons-material/Visibility";

import { nGram } from "n-gram";

export const NGRAM_MIN = 2;
export const NGRAM_MAX = 6;
// Two texts are put in the same cluster when the Jaccard similarity of their
// sets of n-grams is greater than or equal to this threshold
export const JACCARD_THRESHOLD = 0.5;

// Entry fields the n-grams can be computed on, with their translation key
export const NGRAM_FIELDS = [
  { field: "text", labelKey: "snaTools_ngramDetectionFieldText" },
  {
    field: "communityNoteText",
    labelKey: "snaTools_ngramDetectionFieldCommunityNoteText",
  },
];
export const NGRAM_DEFAULT_FIELDS = ["text"];

const tokenize = (text) =>
  text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .match(/[\p{L}\p{N}_#@]+/gu) ?? [];

// Union of the n-grams of each selected field (no n-gram across two fields)
const getNgramSet = (entry, fields, n) => {
  const grams = new Set();
  for (const field of fields) {
    const text = entry[field];
    if (typeof text !== "string" || text === "") continue;
    nGram(n)(tokenize(text)).forEach((gram) => grams.add(gram.join(" ")));
  }
  return grams;
};

const jaccard = (a, b) => {
  let intersection = 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const gram of small) {
    if (large.has(gram)) intersection++;
  }
  return intersection / (a.size + b.size - intersection);
};

/**
 * Groups entries sharing similar word n-grams (Jaccard similarity on the sets
 * of n-grams, connected components above JACCARD_THRESHOLD).
 * Only clusters with at least 2 entries are returned, biggest first.
 */
export const computeNgramClusters = (entries, n, fields) => {
  const items = entries
    .map((entry) => ({ entry, grams: getNgramSet(entry, fields, n) }))
    .filter(({ grams }) => grams.size > 0);

  // Union-find
  const parent = items.map((_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (i, j) => {
    const ri = find(i);
    const rj = find(j);
    if (ri !== rj) parent[rj] = ri;
  };

  // Inverted index so that only texts sharing at least one n-gram are compared
  const index = new Map();
  items.forEach(({ grams }, i) => {
    const candidates = new Set();
    for (const gram of grams) {
      const posting = index.get(gram);
      if (posting) {
        posting.forEach((j) => candidates.add(j));
        posting.push(i);
      } else {
        index.set(gram, [i]);
      }
    }
    candidates.forEach((j) => {
      if (jaccard(grams, items[j].grams) >= JACCARD_THRESHOLD) union(i, j);
    });
  });

  const groups = new Map();
  items.forEach((item, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(item);
  });

  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => {
      const counts = new Map();
      group.forEach(({ grams }) =>
        grams.forEach((gram) => counts.set(gram, (counts.get(gram) ?? 0) + 1)),
      );
      const [topNgram] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
      return { n, topNgram, entries: group.map(({ entry }) => entry) };
    })
    .sort((a, b) => b.entries.length - a.entries.length);
};

/**
 * Clusters for every n from NGRAM_MIN to NGRAM_MAX, biggest clusters first
 * (clusters of equal size keep the order of n, ascending).
 */
export const computeAllNgramClusters = (entries, fields) =>
  Array.from({ length: NGRAM_MAX - NGRAM_MIN + 1 }, (_, i) => NGRAM_MIN + i)
    .flatMap((n) => computeNgramClusters(entries, n, fields))
    .sort((a, b) => b.entries.length - a.entries.length);

export const generateNgramDetectionData = (selectedContent) =>
  selectedContent.filter((entry) =>
    NGRAM_FIELDS.some(({ field }) => entry[field]),
  );

export const NgramDetectionCluster = ({
  keyword,
  result,
  fields,
  setFields,
  setDetailContent,
  setOpenDetailModal,
}) => {
  const clusters = useMemo(
    () => computeAllNgramClusters(result, fields),
    [result, fields],
  );

  const toggleField = (field) =>
    setFields(
      fields.includes(field)
        ? fields.filter((f) => f !== field)
        : [...fields, field],
    );

  const fieldsSelector = (
    <Stack direction="column">
      <Typography>{keyword("snaTools_ngramDetectionFieldsLabel")}</Typography>
      <FormGroup sx={{ pl: 4 }}>
        {NGRAM_FIELDS.map(({ field, labelKey }) => (
          // The label is not a <label>: only the checkbox itself is clickable
          <Stack key={field} direction="row" alignItems="center">
            <Checkbox
              checked={fields.includes(field)}
              // at least one field must stay selected
              disabled={fields.length === 1 && fields.includes(field)}
              onChange={() => toggleField(field)}
              slotProps={{ input: { "aria-label": keyword(labelKey) } }}
              data-testid={`sna-ngram-field-${field}`}
            />
            <Typography component="span">{keyword(labelKey)}</Typography>
          </Stack>
        ))}
      </FormGroup>
    </Stack>
  );

  if (clusters.length === 0) {
    return (
      <Stack direction="column" spacing={2}>
        {fieldsSelector}
        <Alert severity="warning">
          {keyword("snaTools_ngramDetectionNoCluster")}
        </Alert>
      </Stack>
    );
  }

  return (
    <Stack direction="column" spacing={2}>
      {fieldsSelector}
      <TableContainer
        component={Paper}
        sx={{
          maxHeight: "600px",
          overflow: "auto",
        }}
      >
        <Table>
          <TableHead>
            <TableRow>
              <TableCell />
              <TableCell>
                {keyword("snaTools_ngramDetectionClusterHeader")}
              </TableCell>
              <TableCell>
                {keyword("snaTools_ngramDetectionNgramSizeHeader")}
              </TableCell>
              <TableCell>
                {keyword("snaTools_ngramDetectionTopNgramHeader")}
              </TableCell>
              <TableCell>
                {keyword("snaTools_ngramDetectionSizeHeader")}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {clusters.map((cluster, i) => (
              <TableRow key={"ngramClusterRow" + i}>
                <TableCell>
                  <IconButton
                    onClick={() => {
                      setDetailContent(cluster.entries);
                      setOpenDetailModal(true);
                    }}
                  >
                    <VisibilityIcon />
                  </IconButton>
                </TableCell>
                <TableCell>{"Cluster #" + (i + 1)}</TableCell>
                <TableCell>{cluster.n}</TableCell>
                <TableCell>
                  <b>{cluster.topNgram}</b>
                </TableCell>
                <TableCell>{cluster.entries.length}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
};
