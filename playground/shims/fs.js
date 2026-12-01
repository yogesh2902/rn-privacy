// The playground runs rn-privacy's analysis in the browser. Nothing there reads files:
// this stands in for node:fs so the modules load.
const unavailable = () => {
  throw new Error('Files cannot be read in the browser playground.');
};
export default { readFileSync: unavailable, readdirSync: unavailable, statSync: unavailable, existsSync: () => false };
