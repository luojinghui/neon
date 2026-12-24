// Backdrop vocabulary shared by the editor, the renderer and Node.
// Published keys are stored in snapshots: add new ones, never rename or remove.
const places = /** @type {const} */ (['lake', 'rooftop', 'beach', 'park', 'stage', 'snow', 'moon', 'pixel', 'christmas']);
const tones = /** @type {const} */ (['dusk', 'night', 'aurora', 'candy']);
// What lies below the horizon of a photo.
const bases = /** @type {const} */ (['lake', 'city', 'woods', 'none']);
const photoLimits = { edge: 1280, bytes: 512 * 1024, zoom: 2.5 };

module.exports = { places, tones, bases, photoLimits };
