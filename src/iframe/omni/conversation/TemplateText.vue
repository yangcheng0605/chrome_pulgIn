<!-- 公共组件：安全拆分并高亮模板占位符，不解释 HTML 或替换变量值。 -->
<template>
  <span class="template-text"
    ><template v-for="(part, index) in parts" :key="index"
      ><span v-if="part.variable" class="template-variable">{{ part.text }}</span
      ><template v-else>{{ part.text }}</template></template
    ></span
  >
</template>

<script>
import { computed } from 'vue';


/** Split configured template placeholders without interpreting HTML or substituting values. */
function splitTemplateText(value = '') {
  const text = String(value ?? '');
  const parts = [];
  let offset = 0;
  for (const match of text.matchAll(/\{\{[^{}\r\n]+\}\}/g)) {
    if (match.index > offset)
      parts.push({ text: text.slice(offset, match.index), variable: false });
    parts.push({ text: match[0], variable: true });
    offset = match.index + match[0].length;
  }
  if (offset < text.length) parts.push({ text: text.slice(offset), variable: false });
  return parts;
}

export default {
  name: 'IframeTemplateText',
  props: { text: { type: String, default: '' } },
  setup(props) {
    return { parts: computed(() => splitTemplateText(props.text)) };
  },
};
</script>

<style lang="less" scoped>
.template-variable {
  padding: 0 3px;
  border-radius: 3px;
  background: #f2efe5;
  color: #786031;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
  overflow-wrap: anywhere;
}
</style>
