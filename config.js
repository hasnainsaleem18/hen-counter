// Settings for counting. Chosen by testing on photos of the real shed.
self.CFG = {
  hens: { file: 'model/hens.onnx', cls: 14, long: 1600, maybe: 0.15, sure: 0.3 }, // class 14 is "bird"
  eggs: null,      // filled in once an egg model has passed its test
  iou: 0.5,        // boxes that overlap more than this are the same bird
  seconds: 10,
  frames: 5,       // pictures checked in a live count
  fileFrames: 14   // pictures checked in a longer saved video
};
