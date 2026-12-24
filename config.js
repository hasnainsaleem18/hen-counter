// Settings for counting. Chosen by testing on photos and videos of a real shed.
self.CFG = {
  file: 'model/shed3.onnx',
  mb: 38,          // size of the model file, for the progress bar
  long: 1280,      // pictures are checked at this size
  find: [          // what to look for: class in the model, lowest score to show, score to be sure
    { c: 0, cls: 14, maybe: 0.15, sure: 0.35 },   // hens
    { c: 1, cls: 32, maybe: 0.4, sure: 0.4 }      // eggs
  ],
  iou: 0.5,        // boxes that overlap more than this are the same bird
  inside: 0.95,    // if one box is this much inside the other, they are the same bird too
  eggTop: 0.33,    // nothing in the top third of a picture is an egg
  seconds: 40,     // longest recording
  fps: 5,          // pictures a second used to follow the movement in a saved video
  live: 8          // the same, while recording
};
