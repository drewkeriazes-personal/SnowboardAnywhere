import CONTRACT from './contract.json';

/**
 * FEAT-222: the pack format this client reads, the same number as FORMAT_VERSION in MapPacker-SnowboardAnywhere/pipeline/packwriter.py.
 * FEAT-421: it is `formatVersion` in contract.json, this repo's copy of MapPacker's contract/pack-contract.json (`node tools/sync_contract.mjs`;
 * CI fails when the copy differs from MapPacker's main, and MapPacker's tests/test_contract.py compares its own with this repo's main). A pack's
 * meta.json carries the format it was built in as `formatVersion` (absent = 0, built before FEAT-222); the resort picker shows an older one as
 * "needs rebuild". Bump rule and spec: MapPacker's docs/pack-format.md > formatVersion; the game's side lands first or together.
 */
export const PACK_FORMAT = CONTRACT.formatVersion;
