export const TABLE_FRAME_URL = new URL('../../assets/table-frame.png', import.meta.url).href;

export const tableFrameImage = new Image();
tableFrameImage.decoding = 'async';
tableFrameImage.src = TABLE_FRAME_URL;
