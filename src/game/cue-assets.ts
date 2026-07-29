export const CUE_IMAGE_URL = new URL('../../assets/cue.png', import.meta.url).href;

export const cueImage = new Image();
cueImage.decoding = 'async';
cueImage.src = CUE_IMAGE_URL;
