/**
 * dsh-reply-style — Client half.
 *
 * 在「设置 → 通用」注册两行：回复长度、说话风格。视觉对齐官方
 * PreferenceRow（ui-chat/src/client/settings/PreferenceRow.module.css）：
 * 左标题 14/22 primary、描述 12/18 tertiary，右胶囊 height 36px、
 * var(--dsw-radius-md) 圆角、bg-module-platform 底、无边框。
 *
 * 行底那 0.5px 线用 boxShadow 画，不能用 border-bottom：官方
 * GeneralSection.module.css 有 `.section > [data-slot='settings.general.item']
 * > :last-child { border-bottom:none }`，插件根元素永远命中 :last-child。
 *
 * 读写走 ctx.configForms 的 namespace（= profile entry id = dsh-reply-style），
 * 写盘落在该 profile 的 patch 层，host 侧的 section.text 下次组装读到新值。
 */

window.__ModuleLoader__.load({
  id: 'dsh-reply-style',
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-reply-style'

    const LENGTH_OPTIONS = [
      { id: 'off', label: '不注入' },
      { id: 'concise', label: '简洁' },
      { id: 'detailed', label: '详细' },
    ]
    const STYLE_OPTIONS = [
      { id: 'off', label: '不注入' },
      { id: 'neutral', label: '中性' },
      { id: 'student', label: '女大学生' },
      { id: 'writer', label: '女性写作者' },
      { id: 'loli', label: '萝莉' },
      { id: 'yujie', label: '御姐' },
      { id: 'languid', label: '慵懒' },
      { id: 'saojiao', label: '撒娇' },
      { id: 'coquettish', label: '小妖精' },
      { id: 'qianjin', label: '大小姐' },
      { id: 'sharp', label: '毒舌姐姐' },
      { id: 'gentle', label: '温柔' },
      { id: 'scheming', label: '腹黑' },
      { id: 'tsundere', label: '傲娇' },
    ]

    const styles = {
      row: {
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '16px 0',
        boxShadow: 'inset 0 -0.5px 0 0 var(--dsw-alias-border-l2)',
      },
      copy: {
        flex: 1,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        paddingRight: '48px',
      },
      title: {
        fontSize: '14px',
        fontWeight: 400,
        lineHeight: '22px',
        color: 'var(--dsw-alias-label-primary)',
      },
      desc: {
        fontSize: '12px',
        fontWeight: 400,
        lineHeight: '18px',
        color: 'var(--dsw-alias-label-tertiary)',
      },
      pill: {
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        flex: 'none',
      },
      select: {
        appearance: 'none',
        WebkitAppearance: 'none',
        height: '36px',
        minWidth: '132px',
        padding: '0 34px 0 14px',
        border: 'none',
        borderRadius: 'var(--dsw-radius-md)',
        background: 'var(--dsw-alias-bg-module-platform)',
        color: 'var(--dsw-alias-label-primary)',
        font: 'inherit',
        fontSize: '14px',
        lineHeight: '22px',
        cursor: 'pointer',
      },
      chevron: {
        position: 'absolute',
        right: '14px',
        width: '14px',
        height: '14px',
        pointerEvents: 'none',
        color: 'var(--dsw-alias-label-secondary)',
      },
    }

    function chevron() {
      return h('svg', {
        style: styles.chevron,
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1,
        'aria-hidden': true,
      }, h('path', { d: 'M4 6L7.29289 9.29289C7.68342 9.68342 8.31658 9.68342 8.70711 9.29289L12 6' }))
    }

    /**
     * 一行设置：左标题+描述，右胶囊下拉。
     * @param {object} props title/desc/value/options/disabled/onChange
     * @returns {object} React 元素
     */
    function Row({ title, desc, value, options, disabled, onChange }) {
      return h('div', { style: styles.row },
        h('div', { style: styles.copy },
          h('div', { style: styles.title }, title),
          h('div', { style: styles.desc }, desc)),
        h('div', { style: styles.pill },
          h('select', {
            style: { ...styles.select, opacity: disabled ? 0.5 : 1 },
            value,
            disabled,
            'aria-label': title,
            onChange: (event) => { onChange(event.target.value) },
          }, options.map((option) => h('option', { key: option.id, value: option.id }, option.label))),
          chevron()))
    }

    /** 订阅一个 configForms namespace，返回最新快照。 */
    function useFormSnapshot(form) {
      const [snapshot, setSnapshot] = React.useState(() => form.getSnapshot())
      React.useEffect(() => {
        setSnapshot(form.getSnapshot())
        return form.subscribe(() => { setSnapshot(form.getSnapshot()) })
      }, [form])
      return snapshot
    }

    function apply(ctx) {
      // 拿不到 configForms 就不注册，避免把整个设置页拖下水。
      if (!ctx.configForms) {
        return
      }
      const form = ctx.configForms.get(NS)

      function ReplyStyleRows() {
        const snapshot = useFormSnapshot(form)
        const value = snapshot.value ?? {}
        const disabled = snapshot.status !== 'ready' || snapshot.writable === false
        return h(React.Fragment, null,
          h(Row, {
            title: '回复长度',
            desc: '控制回答写多少，默认不注入',
            value: value.length ?? 'off',
            options: LENGTH_OPTIONS,
            disabled,
            onChange: (next) => { void form.set('length', next) },
          }),
          h(Row, {
            title: '说话风格',
            desc: '只改语气，不改长短，默认不注入',
            value: value.style ?? 'off',
            options: STYLE_OPTIONS,
            disabled,
            onChange: (next) => { void form.set('style', next) },
          }))
      }

      ctx.slots.inject('settings.general.item', () => ctx.slots.register({
        name: 'settings.general.item',
        id: 'reply-style',
        order: 32,
      }, ReplyStyleRows))
    }

    exports.apply = apply
    exports.inject = ['slots', 'configForms']
    return module.exports
  },
})
