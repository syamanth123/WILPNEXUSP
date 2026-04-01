import React, { useCallback, useEffect, useRef, useState } from "react";
import ReactPlayer from "react-player";
import { motion, AnimatePresence } from "framer-motion";
import {
  Download,
  Search,
  Play,
  Pause,
  Clock,
  FileText,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

export interface TranscriptSegment {
  text: string;
  start_time: number;
  end_time: number;
}

export interface VideoPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoUrl: string;
  videoTitle: string;
  transcript: TranscriptSegment[];
  initialTimestamp?: number;
  highlightedSegments?: number[];
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ */
/*  Component                                                         */
/* ------------------------------------------------------------------ */

const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  isOpen,
  onClose,
  videoUrl,
  videoTitle,
  transcript,
  initialTimestamp = 0,
  highlightedSegments = [],
}) => {
  const playerRef = useRef<ReactPlayer | null>(null);
  const transcriptContainerRef = useRef<HTMLDivElement | null>(null);
  const segmentRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState(-1);
  const [searchQuery, setSearchQuery] = useState("");
  const [hasSeenInitial, setHasSeenInitial] = useState(false);

  /* ---------- derived state ---------- */

  const highlightedSet = React.useMemo(
    () => new Set(highlightedSegments),
    [highlightedSegments],
  );

  const filteredTranscript = React.useMemo(() => {
    if (!searchQuery.trim()) return transcript;
    const q = searchQuery.toLowerCase();
    return transcript.filter((seg) => seg.text.toLowerCase().includes(q));
  }, [transcript, searchQuery]);

  /* ---------- seek to initial timestamp on open ---------- */

  const handlePlayerReady = useCallback(() => {
    if (!hasSeenInitial && initialTimestamp > 0) {
      playerRef.current?.seekTo(initialTimestamp, "seconds");
      setHasSeenInitial(true);
    }
  }, [hasSeenInitial, initialTimestamp]);

  /* reset state when modal re-opens */
  useEffect(() => {
    if (isOpen) {
      setPlaying(false);
      setCurrentTime(0);
      setActiveSegmentIndex(-1);
      setSearchQuery("");
      setHasSeenInitial(false);
    }
  }, [isOpen]);

  /* ---------- track playback progress ---------- */

  const handleProgress = useCallback(
    (state: { playedSeconds: number }) => {
      const t = state.playedSeconds;
      setCurrentTime(t);

      const idx = transcript.findIndex(
        (seg) => t >= seg.start_time && t < seg.end_time,
      );
      if (idx !== -1 && idx !== activeSegmentIndex) {
        setActiveSegmentIndex(idx);
      }
    },
    [transcript, activeSegmentIndex],
  );

  /* ---------- auto-scroll to active segment ---------- */

  useEffect(() => {
    if (activeSegmentIndex < 0 || searchQuery.trim()) return;
    const el = segmentRefs.current.get(activeSegmentIndex);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeSegmentIndex, searchQuery]);

  /* ---------- click transcript line => seek ---------- */

  const handleSegmentClick = useCallback(
    (seg: TranscriptSegment) => {
      playerRef.current?.seekTo(seg.start_time, "seconds");
      setPlaying(true);
    },
    [],
  );

  /* ---------- download handler ---------- */

  const handleDownload = useCallback(() => {
    const link = document.createElement("a");
    link.href = videoUrl;
    link.download = videoTitle || "video";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [videoUrl, videoTitle]);

  /* ---------- register / unregister segment refs ---------- */

  const setSegmentRef = useCallback(
    (index: number, el: HTMLButtonElement | null) => {
      if (el) {
        segmentRefs.current.set(index, el);
      } else {
        segmentRefs.current.delete(index);
      }
    },
    [],
  );

  /* ---------------------------------------------------------------- */
  /*  Render                                                          */
  /* ---------------------------------------------------------------- */

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn(
          "max-w-[95vw] w-[95vw] h-[90vh] p-0 gap-0 overflow-hidden",
          "bg-gray-950 border-gray-800 text-white",
        )}
      >
        {/* ---- Header ---- */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-800 bg-gray-900/80 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <Play className="h-5 w-5 shrink-0 text-indigo-400" />
            <DialogTitle className="text-base font-semibold truncate text-white">
              {videoTitle}
            </DialogTitle>
            <DialogDescription className="sr-only">Video player for {videoTitle}</DialogDescription>
          </div>

          <div className="flex items-center gap-2 mr-8">
            <span className="text-xs text-gray-400 tabular-nums">
              {formatTime(currentTime)}
            </span>
            <button
              type="button"
              onClick={handleDownload}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium",
                "bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white",
                "transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-gray-950",
              )}
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          </div>
        </div>

        {/* ---- Body: video + transcript ---- */}
        <div className="flex flex-1 min-h-0">
          {/* -- Video panel -- */}
          <div className="w-[65%] flex flex-col bg-black">
            <div className="flex-1 relative">
              <ReactPlayer
                ref={playerRef}
                url={videoUrl}
                playing={playing}
                controls
                width="100%"
                height="100%"
                style={{ position: "absolute", top: 0, left: 0 }}
                onReady={handlePlayerReady}
                onProgress={handleProgress}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                progressInterval={250}
              />
            </div>

            {/* mini playback bar */}
            <div className="flex items-center gap-3 px-4 py-2 bg-gray-900/60 border-t border-gray-800">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="text-gray-300 hover:text-white transition-colors focus:outline-none"
              >
                {playing ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </button>
              <span className="text-xs text-gray-500">
                {playing ? "Playing" : "Paused"}
              </span>
            </div>
          </div>

          {/* -- Transcript panel -- */}
          <div className="w-[35%] flex flex-col border-l border-gray-800 bg-gray-900">
            {/* transcript header */}
            <div className="px-4 py-3 border-b border-gray-800 space-y-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-indigo-400" />
                <h3 className="text-sm font-semibold text-gray-200">
                  Transcript
                </h3>
                <span className="ml-auto text-xs text-gray-500">
                  {transcript.length} segments
                </span>
              </div>

              {/* search */}
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search transcript..."
                  className={cn(
                    "w-full rounded-md border border-gray-700 bg-gray-800 py-1.5 pl-8 pr-3 text-xs text-gray-200",
                    "placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent",
                  )}
                />
              </div>
            </div>

            {/* transcript lines */}
            <div
              ref={transcriptContainerRef}
              className="flex-1 overflow-y-auto px-2 py-2 space-y-1 scrollbar-thin scrollbar-thumb-gray-700 scrollbar-track-transparent"
            >
              <AnimatePresence mode="popLayout">
                {filteredTranscript.length === 0 ? (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center justify-center py-12 text-gray-500"
                  >
                    <Search className="h-8 w-8 mb-2 opacity-40" />
                    <p className="text-xs">No matching segments</p>
                  </motion.div>
                ) : (
                  filteredTranscript.map((seg) => {
                    const originalIndex = transcript.indexOf(seg);
                    const isActive = originalIndex === activeSegmentIndex;
                    const isHighlighted = highlightedSet.has(originalIndex);

                    return (
                      <motion.div
                        key={`${originalIndex}-${seg.start_time}`}
                        layout
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.15 }}
                      >
                        <button
                          ref={(el) => setSegmentRef(originalIndex, el)}
                          type="button"
                          onClick={() => handleSegmentClick(seg)}
                          className={cn(
                            "w-full text-left rounded-md px-3 py-2 text-xs leading-relaxed transition-colors",
                            "hover:bg-gray-800/80 focus:outline-none focus:ring-1 focus:ring-indigo-500",
                            isActive &&
                              "bg-indigo-500/15 border border-indigo-500/30 text-white",
                            !isActive && "text-gray-400",
                            isHighlighted &&
                              !isActive &&
                              "bg-yellow-500/15 border border-yellow-500/30 text-yellow-200",
                          )}
                        >
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 mr-2 rounded px-1.5 py-0.5 text-[10px] font-mono tabular-nums",
                              isActive
                                ? "bg-indigo-500/25 text-indigo-300"
                                : "bg-gray-800 text-gray-500",
                            )}
                          >
                            <Clock className="h-2.5 w-2.5" />
                            {formatTime(seg.start_time)}
                          </span>
                          {seg.text}
                        </button>
                      </motion.div>
                    );
                  })
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default VideoPlayerModal;
