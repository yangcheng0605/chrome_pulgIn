import installDecoder from 'benz-amr-recorder/src/amrnb.js';

// The pinned decoder exposes a worker entry function. Run it from a packaged
// script so extension pages can retain their existing CSP.
installDecoder.call(self);
