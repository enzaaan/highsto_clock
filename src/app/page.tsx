'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

type TimerMode = 'duration' | 'endtime';
type TimerState = 'idle' | 'running' | 'paused' | 'alarm';
type TabType = 'time' | 'timer';

// 背景画像の配列（public/illustrations/ フォルダ内の画像を想定）
const BACKGROUND_IMAGES = [
  'illustrations/bg1.jpg',
  'illustrations/bg2.jpg',
  'illustrations/bg3.jpg',
  'illustrations/bg4.jpg',
  'illustrations/bg5.jpg',
];

export default function Home() {
  // タブ状態
  const [activeTab, setActiveTab] = useState<TabType>('time');

  // 時計の状態
  const [currentTime, setCurrentTime] = useState(new Date());
  const [currentDate, setCurrentDate] = useState(new Date());

  // タイマーの状態
  const [timerMode, setTimerMode] = useState<TimerMode>('duration');
  const [timerState, setTimerState] = useState<TimerState>('idle');
  const [duration, setDuration] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const [endTime, setEndTime] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const [remainingTime, setRemainingTime] = useState(0); // 秒単位

  // フルスクリーン状態
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(true);

  // Exit Fullscreenボタンの表示状態
  const [showExitButton, setShowExitButton] = useState(true);
  const exitButtonTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const mouseMoveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // スライドショー状態
  const [currentBgIndex, setCurrentBgIndex] = useState(0);
  const [nextBgIndex, setNextBgIndex] = useState(1);
  const [bgOpacity, setBgOpacity] = useState(1);
  const slideShowIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const fadeIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const prefersReducedMotion = useRef(false);

  // アラーム関連
  const audioContextRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const alarmIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // prefers-reduced-motion のチェック
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    prefersReducedMotion.current = mediaQuery.matches;

    const handleChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion.current = e.matches;
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // フルスクリーン対応チェック
  useEffect(() => {
    const checkFullscreenSupport = () => {
      const supported =
        !!document.fullscreenEnabled ||
        !!(document as any).webkitFullscreenEnabled ||
        !!(document as any).mozFullScreenEnabled ||
        !!(document as any).msFullscreenEnabled;
      setFullscreenSupported(supported);
    };

    checkFullscreenSupport();

    const handleFullscreenChange = () => {
      const isCurrentlyFullscreen =
        !!document.fullscreenElement ||
        !!(document as any).webkitFullscreenElement ||
        !!(document as any).mozFullScreenElement ||
        !!(document as any).msFullscreenElement;
      setIsFullscreen(isCurrentlyFullscreen);
      if (isCurrentlyFullscreen) {
        setShowExitButton(true);
        resetExitButtonTimeout();
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
    };
  }, []);

  // Exit Fullscreenボタンのタイムアウト管理
  const resetExitButtonTimeout = useCallback(() => {
    if (exitButtonTimeoutRef.current) {
      clearTimeout(exitButtonTimeoutRef.current);
    }
    if (mouseMoveTimeoutRef.current) {
      clearTimeout(mouseMoveTimeoutRef.current);
    }

    if (isFullscreen) {
      exitButtonTimeoutRef.current = setTimeout(() => {
        setShowExitButton(false);
      }, 3000); // 3秒後にフェードアウト
    }
  }, [isFullscreen]);

  // マウス移動でExitボタンを再表示
  useEffect(() => {
    if (!isFullscreen) {
      // フルスクリーンでない場合はタイムアウトをクリア
      if (exitButtonTimeoutRef.current) {
        clearTimeout(exitButtonTimeoutRef.current);
        exitButtonTimeoutRef.current = null;
      }
      return;
    }

    const handleMouseMove = () => {
      setShowExitButton(true);
      resetExitButtonTimeout();
    };

    const handleTouchStart = () => {
      setShowExitButton(true);
      resetExitButtonTimeout();
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('touchstart', handleTouchStart);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('touchstart', handleTouchStart);
      if (exitButtonTimeoutRef.current) {
        clearTimeout(exitButtonTimeoutRef.current);
        exitButtonTimeoutRef.current = null;
      }
    };
  }, [isFullscreen, resetExitButtonTimeout]);

  // スライドショーの管理
  useEffect(() => {
    if (!isFullscreen || prefersReducedMotion.current) {
      // フルスクリーンでない、または reduced-motion の場合は停止
      if (slideShowIntervalRef.current) {
        clearInterval(slideShowIntervalRef.current);
        slideShowIntervalRef.current = null;
      }
      if (fadeIntervalRef.current) {
        clearInterval(fadeIntervalRef.current);
        fadeIntervalRef.current = null;
      }
      setBgOpacity(1);
      return;
    }

    const slideDuration = 30000; // 30秒
    const fadeDuration = 2000; // 2秒のクロスフェード

    const startSlideShow = () => {
      slideShowIntervalRef.current = setInterval(() => {
        setCurrentBgIndex((current) => {
          const next = (current + 1) % BACKGROUND_IMAGES.length;
          setNextBgIndex(next);

          // クロスフェード開始
          let fadeProgress = 0;
          const fadeSteps = 20;
          const fadeStepDuration = fadeDuration / fadeSteps;

          // 既存のフェードインターバルをクリア
          if (fadeIntervalRef.current) {
            clearInterval(fadeIntervalRef.current);
            fadeIntervalRef.current = null;
          }

          setBgOpacity(1); // リセット

          fadeIntervalRef.current = setInterval(() => {
            fadeProgress += 1 / fadeSteps;
            setBgOpacity(1 - fadeProgress);

            if (fadeProgress >= 1) {
              if (fadeIntervalRef.current) {
                clearInterval(fadeIntervalRef.current);
                fadeIntervalRef.current = null;
              }
              setCurrentBgIndex(next);
              setBgOpacity(1);
            }
          }, fadeStepDuration);

          return current;
        });
      }, slideDuration);
    };

    startSlideShow();

    return () => {
      if (slideShowIntervalRef.current) {
        clearInterval(slideShowIntervalRef.current);
        slideShowIntervalRef.current = null;
      }
      if (fadeIntervalRef.current) {
        clearInterval(fadeIntervalRef.current);
        fadeIntervalRef.current = null;
      }
    };
  }, [isFullscreen]);

  // 現在時刻の更新
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(now);
      setCurrentDate(now);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);

    return () => clearInterval(interval);
  }, []);

  // アラーム音の再生
  const playAlarm = useCallback(() => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }

      if (audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume();
      }

      if (oscillatorRef.current) {
        oscillatorRef.current.stop();
        oscillatorRef.current.disconnect();
      }

      const playBeep = () => {
        if (!audioContextRef.current) return;

        const oscillator = audioContextRef.current.createOscillator();
        const gainNode = audioContextRef.current.createGain();

        oscillator.type = 'sine';
        oscillator.frequency.value = 800;
        gainNode.gain.setValueAtTime(0.3, audioContextRef.current.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContextRef.current.currentTime + 0.5);

        oscillator.connect(gainNode);
        gainNode.connect(audioContextRef.current.destination);

        oscillator.start();
        oscillator.stop(audioContextRef.current.currentTime + 0.5);
      };

      playBeep();

      // 既存のインターバルをクリア
      if (alarmIntervalRef.current) {
        clearInterval(alarmIntervalRef.current);
      }

      // 繰り返し再生
      alarmIntervalRef.current = setInterval(() => {
        playBeep();
      }, 500);

      oscillatorRef.current = null;
    } catch (error) {
      console.error('Failed to play alarm:', error);
    }
  }, []);

  // タイマーのカウントダウン
  useEffect(() => {
    if (timerState === 'running' && remainingTime > 0) {
      intervalRef.current = setInterval(() => {
        setRemainingTime((prev) => {
          if (prev <= 1) {
            setTimerState('alarm');
            playAlarm();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [timerState, remainingTime, playAlarm]);

  // アラームのクリーンアップ
  useEffect(() => {
    if (timerState !== 'alarm') {
      if (alarmIntervalRef.current) {
        clearInterval(alarmIntervalRef.current);
        alarmIntervalRef.current = null;
      }
    }
    return () => {
      if (alarmIntervalRef.current) {
        clearInterval(alarmIntervalRef.current);
        alarmIntervalRef.current = null;
      }
    };
  }, [timerState]);

  // document.title の更新
  useEffect(() => {
    if (timerState === 'running' && remainingTime > 0) {
      const hours = Math.floor(remainingTime / 3600);
      const minutes = Math.floor((remainingTime % 3600) / 60);
      const seconds = remainingTime % 60;
      const timeStr = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
      document.title = `${timeStr} | highsto_clock`;
    } else if (timerState === 'alarm') {
      document.title = '⏰ Timer Finished! | highsto_clock';
    } else {
      document.title = 'highsto_clock';
    }
  }, [timerState, remainingTime]);

  // アラーム停止
  const stopAlarm = useCallback(() => {
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    if (oscillatorRef.current) {
      oscillatorRef.current.stop();
      oscillatorRef.current.disconnect();
      oscillatorRef.current = null;
    }
    setTimerState('idle');
    setRemainingTime(0);
  }, []);

  // タイマー開始
  const handleStart = () => {
    let totalSeconds = 0;

    if (timerMode === 'duration') {
      totalSeconds = duration.hours * 3600 + duration.minutes * 60 + duration.seconds;
    } else {
      const now = new Date();
      let targetDate = new Date(now);
      targetDate.setHours(endTime.hours, endTime.minutes, endTime.seconds, 0);

      // 終了時刻が現在より過去の場合は翌日に繰り越す
      if (targetDate <= now) {
        targetDate.setDate(targetDate.getDate() + 1);
      }

      totalSeconds = Math.floor((targetDate.getTime() - now.getTime()) / 1000);
    }

    if (totalSeconds <= 0) {
      alert('タイマー時間は1秒以上にしてください');
      return;
    }

    // AudioContext の初期化/再開
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }

    setRemainingTime(totalSeconds);
    setTimerState('running');
  };

  // タイマー一時停止
  const handlePause = () => {
    setTimerState('paused');
  };

  // タイマー再開
  const handleResume = () => {
    setTimerState('running');
  };

  // タイマーリセット
  const handleReset = () => {
    setTimerState('idle');
    setRemainingTime(0);
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    if (oscillatorRef.current) {
      oscillatorRef.current.stop();
      oscillatorRef.current.disconnect();
      oscillatorRef.current = null;
    }
  };

  // フルスクリーン切り替え
  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        const docEl = document.documentElement as any;
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen();
        } else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
        } else if (docEl.mozRequestFullScreen) {
          await docEl.mozRequestFullScreen();
        } else if (docEl.msRequestFullscreen) {
          await docEl.msRequestFullscreen();
        }
      } else {
        const doc = document as any;
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        } else if (doc.mozCancelFullScreen) {
          await doc.mozCancelFullScreen();
        } else if (doc.msExitFullscreen) {
          await doc.msExitFullscreen();
        }
      }
    } catch (error) {
      console.error('Fullscreen error:', error);
    }
  };

  // 残り時間の表示用フォーマット
  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return {
      hours: String(hours).padStart(2, '0'),
      minutes: String(minutes).padStart(2, '0'),
      seconds: String(secs).padStart(2, '0'),
    };
  };

  // 現在時刻の表示用フォーマット
  const formatCurrentTime = (date: Date) => {
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return { hours, minutes, seconds };
  };

  // 日付の表示用フォーマット
  const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
    const weekday = weekdays[date.getDay()];
    return `${year}-${month}-${day} (${weekday})`;
  };

  // 入力バリデーション
  const validateInput = (value: string, max: number = 99): number => {
    const num = parseInt(value, 10);
    if (isNaN(num) || num < 0) return 0;
    return Math.min(num, max);
  };

  // タイマー状態の表示テキスト
  const getTimerStateText = () => {
    switch (timerState) {
      case 'running':
        return 'Running';
      case 'paused':
        return 'Paused';
      case 'alarm':
        return 'Finished';
      default:
        return 'Idle';
    }
  };

  const currentTimeFormatted = formatCurrentTime(currentTime);
  const remainingTimeFormatted = formatTime(remainingTime);

  // 巨大数字表示コンポーネント（Fullscreen用）
  const LargeTimeDisplay = ({
    hours,
    minutes,
    seconds,
    colorClass,
    glowClass,
  }: {
    hours: string;
    minutes: string;
    seconds: string;
    colorClass: string;
    glowClass: string;
  }) => (
    <div className="flex items-center justify-center gap-4 md:gap-6 lg:gap-8">
      <span
        className={`text-[20vw] md:text-[25vw] lg:text-[30vw] font-orbitron font-light tracking-widest ${colorClass} ${glowClass}`}
        style={{ letterSpacing: '0.15em' }}
      >
        {hours}
      </span>
      <span
        className={`text-[20vw] md:text-[25vw] lg:text-[30vw] font-orbitron font-light ${colorClass} colon-blink`}
        style={{ opacity: 0.8 }}
      >
        :
      </span>
      <span
        className={`text-[20vw] md:text-[25vw] lg:text-[30vw] font-orbitron font-light tracking-widest ${colorClass} ${glowClass}`}
        style={{ letterSpacing: '0.15em' }}
      >
        {minutes}
      </span>
      <span
        className={`text-[20vw] md:text-[25vw] lg:text-[30vw] font-orbitron font-light ${colorClass} colon-blink`}
        style={{ opacity: 0.8 }}
      >
        :
      </span>
      <span
        className={`text-[20vw] md:text-[25vw] lg:text-[30vw] font-orbitron font-light tracking-widest ${colorClass} ${glowClass}`}
        style={{ letterSpacing: '0.15em' }}
      >
        {seconds}
      </span>
    </div>
  );

  return (
    <>
      <style jsx>{`
        .digital-glow {
          text-shadow: 0 0 10px rgba(173, 216, 230, 0.5), 0 0 20px rgba(173, 216, 230, 0.3),
            0 0 30px rgba(173, 216, 230, 0.2);
        }
        .digital-glow-green {
          text-shadow: 0 0 10px rgba(74, 222, 128, 0.5), 0 0 20px rgba(74, 222, 128, 0.3),
            0 0 30px rgba(74, 222, 128, 0.2);
        }
        .digital-glow-yellow {
          text-shadow: 0 0 10px rgba(250, 204, 21, 0.5), 0 0 20px rgba(250, 204, 21, 0.3),
            0 0 30px rgba(250, 204, 21, 0.2);
        }
        .digital-glow-red {
          text-shadow: 0 0 10px rgba(248, 113, 113, 0.5), 0 0 20px rgba(248, 113, 113, 0.3),
            0 0 30px rgba(248, 113, 113, 0.2);
        }
        .colon-blink {
          animation: blink 1s step-end infinite;
        }
        @keyframes blink {
          0%,
          50% {
            opacity: 1;
          }
          51%,
          100% {
            opacity: 0.3;
          }
        }
        .ken-burns {
          animation: kenBurns 30s ease-in-out infinite;
        }
        @keyframes kenBurns {
          0% {
            transform: scale(1) translate(0, 0);
          }
          50% {
            transform: scale(1.05) translate(-1%, 1%);
          }
          100% {
            transform: scale(1) translate(0, 0);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .ken-burns {
            animation: none;
          }
          .colon-blink {
            animation: none;
          }
        }
      `}</style>

      {/* 背景スライドショー（Fullscreen時のみ） */}
      {isFullscreen && (
        <div className="fixed inset-0 z-0 overflow-hidden">
          <div
            className="absolute inset-0 bg-cover bg-center ken-burns"
            style={{
              backgroundImage: `url(/${BACKGROUND_IMAGES[currentBgIndex]})`,
              opacity: bgOpacity,
              transition: prefersReducedMotion.current ? 'none' : 'opacity 2s ease-in-out',
            }}
          />
          <div
            className="absolute inset-0 bg-cover bg-center ken-burns"
            style={{
              backgroundImage: `url(/${BACKGROUND_IMAGES[nextBgIndex]})`,
              opacity: 1 - bgOpacity,
              transition: prefersReducedMotion.current ? 'none' : 'opacity 2s ease-in-out',
            }}
          />
          <div className="absolute inset-0 bg-black/60" />
        </div>
      )}

      <div
        className={`min-h-screen text-white flex flex-col ${
          isFullscreen ? 'bg-black' : 'bg-gradient-to-br from-gray-900 via-black to-gray-900'
        }`}
      >
        {/* ヘッダー（非Fullscreen時のみ） */}
        {!isFullscreen && (
          <div className="flex items-center justify-between p-4 md:p-6 border-b border-gray-800 z-10">
            <div className="text-lg md:text-xl font-mono font-semibold text-cyan-400">
              highsto_clock
            </div>
            <div className="flex items-center gap-4">
              {fullscreenSupported ? (
                <button
                  onClick={toggleFullscreen}
                  className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-xs font-mono transition-colors"
                >
                  Enter Fullscreen
                </button>
              ) : (
                <span className="text-xs text-gray-500 font-mono">
                  Fullscreen not supported
                </span>
              )}
            </div>
          </div>
        )}

        {/* タブ（非Fullscreen時のみ） */}
        {!isFullscreen && (
          <div className="flex border-b border-gray-800 z-10">
            <button
              onClick={() => setActiveTab('time')}
              className={`flex-1 py-3 px-4 font-mono text-sm transition-colors ${
                activeTab === 'time'
                  ? 'bg-gray-800 text-cyan-400 border-b-2 border-cyan-400'
                  : 'bg-transparent text-gray-400 hover:bg-gray-900'
              }`}
            >
              Time
            </button>
            <button
              onClick={() => setActiveTab('timer')}
              className={`flex-1 py-3 px-4 font-mono text-sm transition-colors ${
                activeTab === 'timer'
                  ? 'bg-gray-800 text-cyan-400 border-b-2 border-cyan-400'
                  : 'bg-transparent text-gray-400 hover:bg-gray-900'
              }`}
            >
              Timer
            </button>
          </div>
        )}

        {/* Exit Fullscreenボタン（Fullscreen時のみ、画面隅） */}
        {isFullscreen && (
          <button
            onClick={toggleFullscreen}
            className={`fixed top-4 right-4 z-50 px-4 py-2 bg-black/70 hover:bg-black/90 text-white rounded text-xs font-mono transition-all ${
              showExitButton ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
            style={{
              transition: 'opacity 0.5s ease-in-out',
            }}
          >
            Exit Fullscreen
          </button>
        )}

        {/* コンテンツ */}
        <div
          className={`flex-1 flex items-center justify-center ${
            isFullscreen ? 'p-8 md:p-12 lg:p-16' : 'p-4 md:p-8'
          } ${isFullscreen ? 'relative z-10' : ''}`}
        >
          {activeTab === 'time' ? (
            /* Time タブ */
            <div className="text-center w-full">
              {!isFullscreen && (
                <div className="text-sm md:text-base text-gray-400 mb-4 md:mb-6 font-mono">
                  {formatDate(currentDate)}
                </div>
              )}
              {isFullscreen ? (
                <LargeTimeDisplay
                  hours={currentTimeFormatted.hours}
                  minutes={currentTimeFormatted.minutes}
                  seconds={currentTimeFormatted.seconds}
                  colorClass="text-cyan-50"
                  glowClass="digital-glow"
                />
              ) : (
                <div className="flex items-center justify-center gap-2 md:gap-4 lg:gap-6">
                  <span
                    className="text-7xl md:text-9xl lg:text-[12rem] font-orbitron font-light tracking-widest text-cyan-50 digital-glow"
                    style={{ letterSpacing: '0.1em' }}
                  >
                    {currentTimeFormatted.hours}
                  </span>
                  <span
                    className="text-7xl md:text-9xl lg:text-[12rem] font-orbitron font-light text-cyan-400 colon-blink"
                    style={{ opacity: 0.8 }}
                  >
                    :
                  </span>
                  <span
                    className="text-7xl md:text-9xl lg:text-[12rem] font-orbitron font-light tracking-widest text-cyan-50 digital-glow"
                    style={{ letterSpacing: '0.1em' }}
                  >
                    {currentTimeFormatted.minutes}
                  </span>
                  <span
                    className="text-7xl md:text-9xl lg:text-[12rem] font-orbitron font-light text-cyan-400 colon-blink"
                    style={{ opacity: 0.8 }}
                  >
                    :
                  </span>
                  <span
                    className="text-7xl md:text-9xl lg:text-[12rem] font-orbitron font-light tracking-widest text-cyan-50 digital-glow"
                    style={{ letterSpacing: '0.1em' }}
                  >
                    {currentTimeFormatted.seconds}
                  </span>
                </div>
              )}
            </div>
          ) : (
            /* Timer タブ */
            <div className="w-full max-w-4xl space-y-8">
              {/* 残り時間表示 */}
              {(timerState !== 'idle' || remainingTime > 0) && (
                <div className="text-center">
                  {!isFullscreen && (
                    <div className="text-xs md:text-sm text-gray-400 mb-2 font-mono">
                      {getTimerStateText()}
                    </div>
                  )}
                  {isFullscreen ? (
                    <LargeTimeDisplay
                      hours={remainingTimeFormatted.hours}
                      minutes={remainingTimeFormatted.minutes}
                      seconds={remainingTimeFormatted.seconds}
                      colorClass={
                        timerState === 'alarm'
                          ? 'text-red-400'
                          : remainingTime <= 60
                          ? 'text-yellow-400'
                          : 'text-green-400'
                      }
                      glowClass={
                        timerState === 'alarm'
                          ? 'digital-glow-red'
                          : remainingTime <= 60
                          ? 'digital-glow-yellow'
                          : 'digital-glow-green'
                      }
                    />
                  ) : (
                    <div className="flex items-center justify-center gap-2 md:gap-4 lg:gap-6">
                      <span
                        className={`text-7xl md:text-9xl lg:text-[12rem] font-orbitron font-light tracking-widest ${
                          timerState === 'alarm'
                            ? 'text-red-400 digital-glow-red'
                            : remainingTime <= 60
                            ? 'text-yellow-400 digital-glow-yellow'
                            : 'text-green-400 digital-glow-green'
                        }`}
                        style={{ letterSpacing: '0.1em' }}
                      >
                        {remainingTimeFormatted.hours}
                      </span>
                      <span
                        className={`text-7xl md:text-9xl lg:text-[12rem] font-orbitron font-light ${
                          timerState === 'alarm'
                            ? 'text-red-400'
                            : remainingTime <= 60
                            ? 'text-yellow-400'
                            : 'text-green-400'
                        } colon-blink`}
                        style={{ opacity: 0.8 }}
                      >
                        :
                      </span>
                      <span
                        className={`text-7xl md:text-9xl lg:text-[12rem] font-orbitron font-light tracking-widest ${
                          timerState === 'alarm'
                            ? 'text-red-400 digital-glow-red'
                            : remainingTime <= 60
                            ? 'text-yellow-400 digital-glow-yellow'
                            : 'text-green-400 digital-glow-green'
                        }`}
                        style={{ letterSpacing: '0.1em' }}
                      >
                        {remainingTimeFormatted.minutes}
                      </span>
                      <span
                        className={`text-7xl md:text-9xl lg:text-[12rem] font-orbitron font-light ${
                          timerState === 'alarm'
                            ? 'text-red-400'
                            : remainingTime <= 60
                            ? 'text-yellow-400'
                            : 'text-green-400'
                        } colon-blink`}
                        style={{ opacity: 0.8 }}
                      >
                        :
                      </span>
                      <span
                        className={`text-7xl md:text-9xl lg:text-[12rem] font-orbitron font-light tracking-widest ${
                          timerState === 'alarm'
                            ? 'text-red-400 digital-glow-red animate-pulse'
                            : remainingTime <= 60
                            ? 'text-yellow-400 digital-glow-yellow'
                            : 'text-green-400 digital-glow-green'
                        }`}
                        style={{ letterSpacing: '0.1em' }}
                      >
                        {remainingTimeFormatted.seconds}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* タイマー設定エリア（非Fullscreen時のみ） */}
              {!isFullscreen && (
                <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-4 md:p-6 backdrop-blur-sm">
                  {/* モード切替タブ */}
                  <div className="flex gap-2 mb-6">
                    <button
                      onClick={() => {
                        setTimerMode('duration');
                        if (timerState === 'idle') {
                          handleReset();
                        }
                      }}
                      className={`flex-1 py-2 px-4 rounded-md font-mono text-sm transition-colors ${
                        timerMode === 'duration'
                          ? 'bg-cyan-600 text-white'
                          : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                      }`}
                    >
                      時間指定
                    </button>
                    <button
                      onClick={() => {
                        setTimerMode('endtime');
                        if (timerState === 'idle') {
                          handleReset();
                        }
                      }}
                      className={`flex-1 py-2 px-4 rounded-md font-mono text-sm transition-colors ${
                        timerMode === 'endtime'
                          ? 'bg-cyan-600 text-white'
                          : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                      }`}
                    >
                      終了時刻
                    </button>
                  </div>

                  {/* タイマー入力 */}
                  {timerMode === 'duration' ? (
                    <div className="space-y-4 mb-6">
                      <div className="flex items-center justify-center gap-4">
                        <div className="flex flex-col items-center">
                          <label className="text-xs text-gray-400 mb-2 font-mono">時間</label>
                          <input
                            type="number"
                            min="0"
                            max="99"
                            value={duration.hours}
                            onChange={(e) =>
                              setDuration({ ...duration, hours: validateInput(e.target.value, 99) })
                            }
                            disabled={timerState !== 'idle'}
                            className="w-20 md:w-24 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-center font-mono text-xl text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
                          />
                        </div>
                        <span className="text-2xl text-gray-600 mt-6">:</span>
                        <div className="flex flex-col items-center">
                          <label className="text-xs text-gray-400 mb-2 font-mono">分</label>
                          <input
                            type="number"
                            min="0"
                            max="59"
                            value={duration.minutes}
                            onChange={(e) =>
                              setDuration({
                                ...duration,
                                minutes: validateInput(e.target.value, 59),
                              })
                            }
                            disabled={timerState !== 'idle'}
                            className="w-20 md:w-24 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-center font-mono text-xl text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
                          />
                        </div>
                        <span className="text-2xl text-gray-600 mt-6">:</span>
                        <div className="flex flex-col items-center">
                          <label className="text-xs text-gray-400 mb-2 font-mono">秒</label>
                          <input
                            type="number"
                            min="0"
                            max="59"
                            value={duration.seconds}
                            onChange={(e) =>
                              setDuration({
                                ...duration,
                                seconds: validateInput(e.target.value, 59),
                              })
                            }
                            disabled={timerState !== 'idle'}
                            className="w-20 md:w-24 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-center font-mono text-xl text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4 mb-6">
                      <div className="flex items-center justify-center gap-4">
                        <div className="flex flex-col items-center">
                          <label className="text-xs text-gray-400 mb-2 font-mono">時</label>
                          <input
                            type="number"
                            min="0"
                            max="23"
                            value={endTime.hours}
                            onChange={(e) =>
                              setEndTime({ ...endTime, hours: validateInput(e.target.value, 23) })
                            }
                            disabled={timerState !== 'idle'}
                            className="w-20 md:w-24 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-center font-mono text-xl text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
                          />
                        </div>
                        <span className="text-2xl text-gray-600 mt-6">:</span>
                        <div className="flex flex-col items-center">
                          <label className="text-xs text-gray-400 mb-2 font-mono">分</label>
                          <input
                            type="number"
                            min="0"
                            max="59"
                            value={endTime.minutes}
                            onChange={(e) =>
                              setEndTime({ ...endTime, minutes: validateInput(e.target.value, 59) })
                            }
                            disabled={timerState !== 'idle'}
                            className="w-20 md:w-24 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-center font-mono text-xl text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
                          />
                        </div>
                        <span className="text-2xl text-gray-600 mt-6">:</span>
                        <div className="flex flex-col items-center">
                          <label className="text-xs text-gray-400 mb-2 font-mono">秒</label>
                          <input
                            type="number"
                            min="0"
                            max="59"
                            value={endTime.seconds}
                            onChange={(e) =>
                              setEndTime({ ...endTime, seconds: validateInput(e.target.value, 59) })
                            }
                            disabled={timerState !== 'idle'}
                            className="w-20 md:w-24 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-center font-mono text-xl text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* コントロールボタン */}
                  <div className="flex flex-wrap gap-3 justify-center">
                    {timerState === 'idle' && (
                      <button
                        onClick={handleStart}
                        className="px-6 py-3 bg-cyan-600 hover:bg-cyan-700 text-white rounded-md font-mono text-sm transition-colors min-w-[100px]"
                      >
                        Start
                      </button>
                    )}
                    {timerState === 'running' && (
                      <>
                        <button
                          onClick={handlePause}
                          className="px-6 py-3 bg-yellow-600 hover:bg-yellow-700 text-white rounded-md font-mono text-sm transition-colors min-w-[100px]"
                        >
                          Pause
                        </button>
                        <button
                          onClick={handleReset}
                          className="px-6 py-3 bg-gray-700 hover:bg-gray-600 text-white rounded-md font-mono text-sm transition-colors min-w-[100px]"
                        >
                          Reset
                        </button>
                      </>
                    )}
                    {timerState === 'paused' && (
                      <>
                        <button
                          onClick={handleResume}
                          className="px-6 py-3 bg-green-600 hover:bg-green-700 text-white rounded-md font-mono text-sm transition-colors min-w-[100px]"
                        >
                          Resume
                        </button>
                        <button
                          onClick={handleReset}
                          className="px-6 py-3 bg-gray-700 hover:bg-gray-600 text-white rounded-md font-mono text-sm transition-colors min-w-[100px]"
                        >
                          Reset
                        </button>
                      </>
                    )}
                    {timerState === 'alarm' && (
                      <button
                        onClick={stopAlarm}
                        className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white rounded-md font-mono text-sm transition-colors min-w-[120px] animate-pulse"
                      >
                        Stop Alarm
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
