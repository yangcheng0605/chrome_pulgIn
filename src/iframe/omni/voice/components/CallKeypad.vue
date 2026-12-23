<!-- 组件：通话中的 DTMF 按键面板，仅向当前可控通话发送数字。 -->
<template>
  <div class="call-keypad-backdrop" @click.self="$emit('close')" @keydown="keydown">
    <section
      class="call-keypad"
      role="dialog"
      aria-modal="true"
      :aria-label="t('workbench.keypad')"
    >
      <div class="handle" aria-hidden="true"></div>
      <header>
        <strong>{{ t('workbench.keypad') }}</strong>
        <a-button
          type="text"
          ref="closeButton"
          :aria-label="t('workbench.close')"
          @click="$emit('close')"
        >
          <CloseOutlined />
        </a-button>
      </header>
      <div class="keypad-content">
        <output class="digits" aria-live="polite">{{ digits }}</output>
        <p v-if="failed" class="error" role="alert">{{ t('workbench.dtmfFailed') }}</p>
        <div class="keys">
          <a-button
            type="text"
            v-for="digit in '123456789*0#'"
            :key="digit"
            @click="press(digit)"
          >
            {{ digit }}<span>{{ letters[digit] || '' }}</span>
          </a-button>
        </div>
      </div>
    </section>
  </div>
</template>
<script>
import { Button } from 'ant-design-vue';
import i18n from '../../i18n_config.js';
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { CloseOutlined } from '@ant-design/icons-vue';
const { t } = i18n.global;

export default {
  name: 'IframeCallKeypad',
  components: { AButton: Button, CloseOutlined },
  props: {
    sendDigit: { type: Function, required: true },
  },
  emits: ['close'],
  setup(props, { emit }) {
    const digits = ref('');
    const failed = ref(false);
    const closeButton = ref(null);
    const letters = {
      2: 'ABC',
      3: 'DEF',
      4: 'GHI',
      5: 'JKL',
      6: 'MNO',
      7: 'PQRS',
      8: 'TUV',
      9: 'WXYZ',
      0: '+',
    };
    let previousFocus;
    let disposed = false;
    async function press(digit) {
      if (!/^[0-9*#]$/.test(String(digit))) return false;
      let sent = false;
      try {
        sent = await props.sendDigit(String(digit)) === true;
      } catch (_) { /* Treat a rejected send as a failed key. */ }
      if (disposed) return false;
      failed.value = !sent;
      if (sent) digits.value = (digits.value + digit).slice(-80);
      return sent;
    }
    function keydown(event) {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        emit('close');
      } else if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        event.stopPropagation();
      } else if (!event.ctrlKey && !event.metaKey && !event.altKey && /^[0-9*#]$/.test(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) void press(event.key);
      }
    }
    onMounted(() => {
      previousFocus = document.activeElement;
      nextTick(() => (closeButton.value?.$el || closeButton.value)?.focus({ preventScroll: true }));
    });
    onBeforeUnmount(() => {
      disposed = true;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    });
    return { t, digits, failed, closeButton, letters, press, keydown };
  },
};
</script>
<style lang="less" scoped>
@import '../../styles/controls.less';
.workbench-button-layout();

.call-keypad-backdrop {
  position: absolute;
  z-index: 36;
  inset: 0;
  display: flex;
  align-items: flex-end;
  overflow: hidden;
  background: rgba(16, 41, 32, 0.32);
}
.call-keypad {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: ~'min(85%, 560px)';
  overflow: hidden;
  padding: 12px 20px max(20px, env(safe-area-inset-bottom));
  border-radius: 24px 24px 0 0;
  background: #fff;
  color: #18372e;
  .keypad-content {
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .handle,
  header {
    flex-shrink: 0;
  }
  .handle {
    width: 42px;
    height: 5px;
    margin: 2px auto 14px;
    border-radius: 4px;
    background: #d5e0da;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 14px;
    button {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: 9px;
      background: #f0f5f2;
      color: #5c7169;
      cursor: pointer;
    }
  }
  .digits {
    display: block;
    min-height: 44px;
    line-height: 44px;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: right;
    font-size: 22px;
    white-space: nowrap;
  }
  .error {
    color: #b54343;
    font-size: 12px;
  }
  .keys {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin: 10px 6px 0;
    button {
      justify-self: center;
      width: 54px;
      height: 54px;
      border: 0;
      border-radius: 50%;
      background: #f2f5f3;
      color: #26463a;
      font-size: 20px;
      line-height: 1;
      cursor: pointer;
      span {
        display: block;
        min-height: 8px;
        margin-top: 1px;
        color: #81948b;
        font-size: 7px;
        letter-spacing: 0.13em;
      }
      &:active {
        background: #e3eee8;
      }
    }
  }
}
.call-keypad-backdrop.iframe-keypad-enter-active,
.call-keypad-backdrop.iframe-keypad-leave-active {
  transition: background-color 0.24s ease;
  .call-keypad {
    transition: transform 0.24s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
}
.call-keypad-backdrop.iframe-keypad-enter-from,
.call-keypad-backdrop.iframe-keypad-leave-to {
  background-color: transparent;
  .call-keypad {
    transform: translateY(100%);
  }
}
.call-keypad-backdrop.iframe-keypad-leave-active {
  transition-duration: 0.18s;
  .call-keypad {
    transition-duration: 0.18s;
  }
}
@media (prefers-reduced-motion: reduce) {
  .call-keypad-backdrop.iframe-keypad-enter-active,
  .call-keypad-backdrop.iframe-keypad-leave-active {
    transition-duration: 0.01ms;
    .call-keypad {
      transition-duration: 0.01ms;
    }
  }
}
@media (max-height: 500px) {
  .call-keypad .keys {
    gap: 6px;
    button {
      width: 44px;
      height: 44px;
    }
  }
}
</style>
