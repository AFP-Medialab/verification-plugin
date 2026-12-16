import React, { useMemo } from "react";

import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Select from "@mui/material/Select";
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
export const NGRAM_DEFAULT = 2;
// Two texts are put in the same cluster when the Jaccard similarity of their
// sets of n-grams is greater than or equal to this threshold
export const JACCARD_THRESHOLD = 0.5;

const tokenize = (text) =>
  text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .match(/[\p{L}\p{N}_#@]+/gu) ?? [];

const getNgramSet = (text, n) =>
  new Set(nGram(n)(tokenize(text)).map((gram) => gram.join(" ")));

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
export const computeNgramClusters = (entries, n = NGRAM_DEFAULT) => {
  const items = entries
    .map((entry) => ({ entry, grams: getNgramSet(entry.text ?? "", n) }))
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
      return { topNgram, entries: group.map(({ entry }) => entry) };
    })
    .sort((a, b) => b.entries.length - a.entries.length);
};

export const generateNgramDetectionData = (selectedContent) =>
  selectedContent.filter((entry) => entry.text);

export const NgramDetectionCluster = ({
  keyword,
  result,
  n,
  setN,
  setDetailContent,
  setOpenDetailModal,
}) => {
  const clusters = useMemo(() => computeNgramClusters(result, n), [result, n]);

  return (
    <Stack direction="column" spacing={2}>
      <Stack direction="row" spacing={2} alignItems="center">
        <Typography>{keyword("snaTools_ngramDetectionSizeLabel")}</Typography>
        <Select
          size="small"
          value={n}
          onChange={(e) => setN(e.target.value)}
          data-testid="sna-ngram-size-select"
        >
          {Array.from(
            { length: NGRAM_MAX - NGRAM_MIN + 1 },
            (_, i) => NGRAM_MIN + i,
          ).map((value) => (
            <MenuItem key={value} value={value}>
              {value}
            </MenuItem>
          ))}
        </Select>
      </Stack>
      {clusters.length === 0 ? (
        <Typography>{keyword("snaTools_ngramDetectionNoCluster")}</Typography>
      ) : (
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
                  <TableCell>{cluster.topNgram}</TableCell>
                  <TableCell>{cluster.entries.length}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Stack>
  );
};
