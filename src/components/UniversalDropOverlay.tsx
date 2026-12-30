import { AnimatePresence, motion } from 'framer-motion';
import { UploadCloud } from 'lucide-react';
import { detectWorkspaceForFile } from '../utils/studioLogic';

interface UniversalDropOverlayProps {
  visible: boolean;
  detectedFileName: string | null;
}

export function UniversalDropOverlay({ visible, detectedFileName }: UniversalDropOverlayProps) {
  const target = detectedFileName ? detectWorkspaceForFile(detectedFileName) : null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 bg-[#07070C]/85 backdrop-blur-xl flex items-center justify-center p-6 pointer-events-none"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="w-full max-w-lg rounded-2xl border border-dashed border-indigo-400/60 bg-indigo-500/[0.08] p-12 text-center shadow-[0_24px_80px_rgba(99,102,241,0.2)]"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center text-indigo-200 mb-5">
              <UploadCloud className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-semibold text-[#F4F4F6] tracking-tight">
              Drop file anywhere to open
            </h2>
            <p className="text-sm text-[#9A9AA6] mt-2 leading-relaxed">
              {target
                ? `Detected ${target.kindLabel} — routing directly to ${
                    target.workspace === 'docs'
                      ? target.docMode === 'slides'
                        ? 'Slide Forge'
                        : 'Doc Forge'
                      : target.workspace.toUpperCase()
                  }`
                : 'PDF, DOCX, PPTX, Markdown, MP3, WAV, MP4, WebM, PNG, JPG, and WebP auto-route instantly.'}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
