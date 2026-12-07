// Whitelist fields -> prevents mass assignment / unauthorized field updates
module.exports = (obj = {}, fields = []) =>
  fields.reduce((acc, f) => {
    if (Object.prototype.hasOwnProperty.call(obj, f) && obj[f] !== undefined) acc[f] = obj[f];
    return acc;
  }, {});
