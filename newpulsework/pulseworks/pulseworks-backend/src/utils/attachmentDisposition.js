const encodeRfc5987Value = (value) => encodeURIComponent(value)
  .replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`);

module.exports = (filename) => `attachment; filename*=UTF-8''${encodeRfc5987Value(filename)}`;
