<!-- 组件：只读绘制远端音频活动波形，可调整高度、灵敏度、平滑和刷新节奏。 -->
<template>
  <span class="remote-waveform" :class="{ unavailable: !ready }" :aria-hidden="!ready">
    <!-- width/height 是画布内部坐标；页面实际尺寸由底部 CSS 控制，调显示高度优先改 CSS。 -->
    <canvas ref="canvas" width="144" height="88" role="img"
      :aria-label="t('workbench.remoteAudioWaveform')" :title="t('workbench.remoteAudioWaveform')"></canvas>
  </span>
</template>

<script>
import { inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import i18n from '../../i18n_config.js';
import { createRemoteWaveform } from '../utils/remoteWaveform.js';

export default {
  props: { active: Boolean },
  setup(props) {
    const canvas = ref(null), ready = ref(false);
    const getAudio = inject('iframeRemoteAudio', () => null);
    let analysis, drawing, reducedMotion, visibilityObserver;
    let inView = true;
    // 每根柱子的平滑幅度缓存。调整柱子数量时，这里的 12 与 paint 中的 bars 必须同步。
    const levels = new Float32Array(12);
    function paint(samples) {
      if (!drawing) return;
      const { width, height } = canvas.value;
      drawing.clearRect(0, 0, width, height);
      drawing.strokeStyle = '#58dfa0';
      // 柱宽（画布坐标单位，最终随 CSS 缩放）；round 让柱子两端呈圆头。
      drawing.lineWidth = 5;
      drawing.lineCap = 'round';
      drawing.beginPath();
      // 把远端音频的时域采样分成 12 段，每段算一根柱子；不是按频率划分的频谱。
      // bars 越大柱子越密，需同时加宽容器或减小 lineWidth，避免相互挤压。
      const bars = 12, size = Math.floor(samples.length / bars);
      for (let bar = 0; bar < bars; bar++) {
        let energy = 0;
        // 无声采样值约为 128，归一化后计算每段的均方根（RMS）响度。
        for (let i = bar * size; i < (bar + 1) * size; i++) energy += ((samples[i] - 128) / 128) ** 2;
        // 视觉灵敏度：3 是增益，调大后小声音也会明显起伏；仅影响绘制，不改变通话音量。
        // Math.min(1, ...) 限制最大幅度。增益过大会频繁顶满，让尖峰变成一排等高柱子。
        const amplitude = Math.min(1, Math.sqrt(energy / size) * 3);
        // 起伏跟随系数（0 < 值 <= 1）：调大更灵敏、尖峰更明显；调小更缓慢、平滑。
        // 当前上升和回落共用 .22，没有独立的尖峰保持；效果也受下面刷新间隔影响。
        levels[bar] += (amplitude - levels[bar]) * .8;
        // 静音基础半高：.1 表示上下各占画布高度 10%，总高度约 20%（另含圆头）。
        // 想让初始柱子更高就调大 .1；它也会压缩剩余的动态起伏空间。
        const baseline = height * .1;
        // 最终半高 = 基础半高 + 平滑幅度 × 可用空间；5 是上下边距（画布坐标）。
        // 调小边距可让最大尖峰更高，但需保留圆头空间，避免贴边裁切。
        const extent = baseline + levels[bar] * (height / 2 - 10 - baseline);
        const x = (bar + .5) * width / bars;
        drawing.moveTo(x, height / 2 - extent);
        drawing.lineTo(x, height / 2 + Math.max(1, extent));
      }
      drawing.stroke();
      ready.value = true;
    }
    onMounted(() => {
      try { drawing = canvas.value?.getContext('2d'); } catch (_) { return; }
      if (!drawing) return;
      reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      analysis = createRemoteWaveform({ getAudio, onSamples: paint,
        onUnavailable: () => { ready.value = false; levels.fill(0); },
        // 绘制最小间隔（毫秒）：普通模式 100 ≈ 每秒最多 10 次；调大更慢，调小更快。
        // 250 用于系统“减少动态效果”偏好。这里只调波形刷新，不改变音频播放速度。
        getFrameInterval: () => reducedMotion?.matches ? 250 : 100 });
      analysis.setActive(props.active);
      if (typeof IntersectionObserver !== 'undefined') {
        visibilityObserver = new IntersectionObserver(entries => {
          inView = entries[0]?.isIntersecting !== false;
          analysis.setActive(props.active && inView);
        });
        visibilityObserver.observe(canvas.value);
      }
    });
    watch(() => props.active, value => analysis?.setActive(value && inView), { flush: 'sync' });
    onBeforeUnmount(() => { visibilityObserver?.disconnect(); analysis?.dispose(); drawing = null; });
    return { canvas, ready, t: i18n.global.t };
  },
};
</script>

<style scoped>
/* 波形占位尺寸：height 是显示高度上限。想整体增高，需和 canvas 的 height 一起调整。 */
.remote-waveform { display: inline-flex; flex: none; width: 72px; height: 24px; align-items: center; }
.remote-waveform.unavailable { visibility: hidden; }
/* 当前画布期望高 50px，但 max-height:100% 会受外层 24px 限制，实际最多显示 24px。
   调宽度时同步修改外层 width；增高后也留意父级通话栏是否有固定高度或裁切。 */
canvas { display: block; width: 72px; height: 50px; max-height: 100%; }
</style>
