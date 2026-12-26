# Models and libraries by others

Atoms 3d Converter itself is under the [MIT License](LICENSE): anyone may use it, also commercially. The parts below were
made by others and keep their own licences. Only the items marked **included** are in this repository; `setup.sh` downloads
the rest from their makers.

## In this repository
| Part | Used for | Licence |
|---|---|---|
| [Three.js](https://github.com/mrdoob/three.js) r170, **included** in `web/vendor/three` | drawing the crystal | MIT, [copy](web/vendor/three/LICENSE). Only the import paths of its add-ons were changed |
| [Saira](https://github.com/Omnibus-Type/Saira) typeface, **included** in `web/fonts` | text on the pages | SIL Open Font License 1.1, [copy](web/fonts/OFL.txt) |
| Cat photo by Stefan van der Walt, from [scikit-image](https://github.com/scikit-image/scikit-image), **included** | examples | CC0 |

The portrait, fantasy, soldier, robot, knight and front-side-back pictures were made with AI by the developer. They show no real person.
The free models in `models/` were made from these pictures and are [CC0](models/README.md).

## Models
| Model | Used for | Licence |
|---|---|---|
| [BiRefNet](https://huggingface.co/ZhengPeng7/BiRefNet), ONNX file from [rembg](https://github.com/danielgatis/rembg) | cutting out the subject. `setup.sh` rewrites some of its steps for graphics cards; what it answers stays the same | MIT |
| [Depth Anything 3 Mono Large](https://huggingface.co/depth-anything/DA3MONO-LARGE), [ONNX version](https://huggingface.co/Jens-Duttke/Depth-Anything-3-MONO-ONNX) | depth for Photo relief | Apache 2.0 |
| [Pixal3D](https://huggingface.co/TencentARC/Pixal3D) by Tencent, [files for ComfyUI](https://huggingface.co/Comfy-Org/Pixal3D), optional | Full 3D | MIT |
| [TRELLIS.2](https://huggingface.co/microsoft/TRELLIS.2-4B) by Microsoft, part of the Pixal3D files | Full 3D | MIT |
| [DINOv3](https://github.com/facebookresearch/dinov3) by Meta, part of the Pixal3D files | reading the picture for Full 3D | [DINOv3 License](https://ai.meta.com/resources/models-and-libraries/dinov3-license/) |
| NAF, part of the Pixal3D files | sharpening what DINOv3 reads | Apache 2.0 |

**Built with DINOv3.** Its licence is Meta's own, not an open source one. It allows use without a fee, but rules out some
uses (military and weapons work among them) and asks anyone who passes the model on to include the licence. It applies only
if you install Full 3D.

## Programs and Python libraries
| Part | Used for | Licence |
|---|---|---|
| [ComfyUI](https://github.com/Comfy-Org/ComfyUI), optional, run as a separate program | runs the Full 3D model | GPL-3.0 |
| [PyTorch](https://github.com/pytorch/pytorch), optional, installed for ComfyUI | runs the Full 3D model | BSD-3-Clause |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | runs the picture models | MIT |
| [ONNX Runtime WebGPU](https://pypi.org/project/onnxruntime-ep-webgpu/), its add-on for graphics cards | speed, on any card with Vulkan | MIT |
| [ONNX](https://github.com/onnx/onnx) | fitting the BiRefNet file to graphics cards, once | Apache 2.0 |
| [NumPy](https://github.com/numpy/numpy) | calculations | BSD-3-Clause |
| [Pillow](https://github.com/python-pillow/Pillow) | opening pictures | MIT-CMU |
| [huggingface_hub](https://github.com/huggingface/huggingface_hub) | downloading models | Apache 2.0 |
| NVIDIA CUDA libraries, optional, installed with PyTorch for Full 3D only | runs the Full 3D model | NVIDIA's own licence |
| [pytest](https://github.com/pytest-dev/pytest) | tests only | MIT |

This list is a guide, not legal advice. Read the licences themselves before you sell work that depends on them.
