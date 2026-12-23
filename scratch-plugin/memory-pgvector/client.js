/**
 * Browser half of the pgvector personal-memory plugin: the settings card for
 * the live recall and tool limits, served from the Loader row whose package
 * declares `dsh.client`. The card edits the six top-level volatile Config
 * fields; storage, identity, and embedding settings stay in the profile
 * configuration because changing them remounts the plugin.
 */

window.__ModuleLoader__.load({
  id: 'dsh-memory-pgvector',
  meta() {
    return {
      stylesheets: {
        'memory-pgvector.css': {
          text: () => `.memory-pgvector-note {
  margin: 0 0 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-tertiary);
}

.memory-pgvector-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}

.memory-pgvector-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.memory-pgvector-label {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.5;
  color: var(--dsw-alias-label-primary);
}

.memory-pgvector-badges {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.memory-pgvector-reset {
  appearance: none;
  border: 0;
  padding: 0;
  background: none;
  font: inherit;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}

.memory-pgvector-reset:disabled {
  opacity: 0.4;
  cursor: default;
}

.memory-pgvector-reset:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}

.memory-pgvector-control {
  display: flex;
  align-items: center;
  gap: 12px;
}

.memory-pgvector-hint {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary);
}`,
        },
      },
    }
  },
  factory(require) {
    const { createElement: h } = require('react')
    const {
      SettingsForm,
      SettingsFormModel,
      SettingsValueField,
      Switch,
      Tag,
      settingsNumberField,
    } = require('@deepseek-ai/dsh-client-ui-primitives')

    /** Dictionary namespace owned by this card. */
    const NS = 'settings.memoryPgvector'
    /** Loader row id the Host serves the form under; also the section id. */
    const ENTRY_ID = 'memory-pgvector'
    /** Key identifying this package's row page on the Plugins page. */
    const ROW_CONFIG_KEY = 'dsh-memory-pgvector#memory-pgvector'
    /** Style names registered through the bundle metadata. */
    const css = {
      note: 'memory-pgvector-note',
      field: 'memory-pgvector-field',
      head: 'memory-pgvector-head',
      label: 'memory-pgvector-label',
      badges: 'memory-pgvector-badges',
      reset: 'memory-pgvector-reset',
      control: 'memory-pgvector-control',
      hint: 'memory-pgvector-hint',
    }

    const en = {
      title: 'Personal memory',
      summary: 'Recall and tool limits for your private pgvector memory.',
      description: 'Changes apply to the next turn or tool call without reloading the plugin.',
      storageNote: 'Database, tenant, identity, and embedding settings are set in the profile configuration and apply on restart.',
      enabled: 'Recall memories automatically',
      enabledHint: 'Before the first step of a turn, search saved memories and attach the closest ones to the request.',
      limit: 'Memories recalled per turn',
      limitHint: 'How many saved memories automatic recall may attach, 1-20.',
      minScore: 'Automatic recall similarity floor',
      minScoreHint: 'Lowest cosine similarity automatic recall accepts, 0-1.',
      maxChars: 'Recall character budget',
      maxCharsHint: 'Upper bound on the injected memory block, 200-20000 characters.',
      toolLimit: 'Search results by default',
      toolLimitHint: 'Default result count for memory_search, 1-20.',
      toolMinScore: 'Search similarity floor',
      toolMinScoreHint: 'Default cosine floor for memory_search, 0-1.',
      overridden: 'Overridden',
      reset: 'Reset to default',
      readOnly: 'This deployment stores settings read-only.',
      unavailable: 'This plugin is not loaded, so it cannot be configured right now.',
      save: 'Save',
      saving: 'Saving…',
      saveFailed: 'The deployment did not accept these values; they were left for you to correct.',
      invalidNumber: 'Enter a number in the allowed range, or leave blank to use the default.',
    }

    const zh = {
      title: '个人记忆',
      summary: '私有 pgvector 记忆库的自动召回与工具默认值。',
      description: '修改会在下一轮对话或下一次工具调用时生效，无需重载插件。',
      storageNote: '数据库、租户、身份与向量模型设置在 profile 配置中指定，重启后生效。',
      enabled: '自动召回记忆',
      enabledHint: '每轮第一步检索已保存的记忆，并把最相关的几条附加到请求中。',
      limit: '每轮召回条数',
      limitHint: '自动召回最多附加几条记忆，范围 1-20。',
      minScore: '自动召回相似度下限',
      minScoreHint: '自动召回接受的最低余弦相似度，范围 0-1。',
      maxChars: '召回字符预算',
      maxCharsHint: '注入记忆块的字符上限，范围 200-20000。',
      toolLimit: '默认搜索结果数',
      toolLimitHint: 'memory_search 的默认返回条数，范围 1-20。',
      toolMinScore: '搜索相似度下限',
      toolMinScoreHint: 'memory_search 的默认余弦下限，范围 0-1。',
      overridden: '已覆盖',
      reset: '恢复默认',
      readOnly: '本部署的设置为只读。',
      unavailable: '该插件当前未加载，暂时无法配置。',
      save: '保存',
      saving: '保存中…',
      saveFailed: '本部署没有接受这些值，已保留供你修改。',
      invalidNumber: '请填写范围内的数字；留空表示使用默认值。',
    }

    /** Build the shared form frame's copy. */
    function formLabels(t) {
      return {
        unavailable: t('unavailable'),
        readOnly: t('readOnly'),
        saveFailed: t('saveFailed'),
        save: t('save'),
        saving: t('saving'),
      }
    }

    /** A whole-number field bounded like the Host schema. */
    function boundedInteger(field, min, max) {
      const base = settingsNumberField(field)
      return {
        field,
        format: base.format,
        parse(text) {
          const write = base.parse(text)
          if (write === undefined || write.kind === 'clear') return write
          return typeof write.value === 'number' && Number.isInteger(write.value)
            && write.value >= min && write.value <= max ? write : undefined
        },
      }
    }

    /** A similarity floor bounded like the Host schema. */
    function boundedScore(field) {
      const base = settingsNumberField(field)
      return {
        field,
        format: base.format,
        parse(text) {
          const write = base.parse(text)
          if (write === undefined || write.kind === 'clear') return write
          return typeof write.value === 'number' && write.value >= 0 && write.value <= 1 ? write : undefined
        },
      }
    }

    /** The switch writes the schema's boolean spelling and leaves clearing to reset. */
    const ENABLED_SPEC = {
      field: 'autoRecallEnabled',
      format: value => typeof value === 'boolean' ? String(value) : '',
      parse(text) {
        if (text === 'true') return { kind: 'set', value: true }
        if (text === 'false') return { kind: 'set', value: false }
        return text.trim() === '' ? { kind: 'clear' } : undefined
      },
    }

    /** Fields this card edits, in display order. */
    const FIELDS = [
      ENABLED_SPEC,
      boundedInteger('autoRecallLimit', 1, 20),
      boundedScore('autoRecallMinScore'),
      boundedInteger('autoRecallMaxChars', 200, 20000),
      boundedInteger('toolLimit', 1, 20),
      boundedScore('toolMinScore'),
    ]

    /** Stage one entry's live fields until the explicit save. */
    class MemoryCardController {
      constructor(scope) {
        this.form = new SettingsFormModel(scope, FIELDS)
        this.store = this.form.bind(() => this.projection())
      }

      projection() {
        return {
          ...this.form.shell(),
          autoRecallEnabled: this.form.field('autoRecallEnabled'),
          autoRecallLimit: this.form.field('autoRecallLimit'),
          autoRecallMinScore: this.form.field('autoRecallMinScore'),
          autoRecallMaxChars: this.form.field('autoRecallMaxChars'),
          toolLimit: this.form.field('toolLimit'),
          toolMinScore: this.form.field('toolMinScore'),
        }
      }

      inject() {
        return { hooks: { memoryCard: this.store }, ...this.form.actions() }
      }

      dispose() {
        this.form.dispose()
      }
    }

    /** The automatic-recall switch with its override badge and reset. */
    function enabledRow(t, state, disabled, edit, resetField) {
      const id = 'plugin-config-memory-auto-recall'
      const hintId = `${id}-hint`
      return h('div', { className: css.field },
        h('div', { className: css.head },
          h('span', { className: css.label }, t('enabled')),
          state.overridden
            ? h('span', { className: css.badges },
              h(Tag, { tone: 'neutral' }, t('overridden')),
              h('button', {
                type: 'button',
                className: css.reset,
                disabled,
                onClick: () => resetField('autoRecallEnabled'),
              }, t('reset')))
            : null),
        h('div', { className: css.control },
          h('p', { className: css.hint, id: hintId }, t('enabledHint')),
          h(Switch, {
            checked: state.text === 'true',
            label: t('enabled'),
            describedBy: hintId,
            disabled,
            onChange: next => edit('autoRecallEnabled', next ? 'true' : 'false'),
          })))
    }

    /** One bounded numeric field over the shared form control. */
    function numberRow(t, state, disabled, field, id, labelKey, hintKey, numeric, edit, resetField) {
      return h(SettingsValueField, {
        id,
        label: t(labelKey),
        hint: t(hintKey),
        overriddenLabel: t('overridden'),
        resetLabel: t('reset'),
        invalidLabel: t('invalidNumber'),
        numeric,
        disabled,
        text: state.text,
        overridden: state.overridden,
        invalid: state.invalid,
        onEdit: text => edit(field, text),
        onReset: () => resetField(field),
      })
    }

    /** Render the summary line or the full staged form. */
    function MemoryCard(props) {
      const { t } = props
      const state = props.useMemoryCard(snapshot => snapshot)
      if (props.view === 'summary') return t('summary')
      const disabled = !state.writable
      return h(SettingsForm, {
        labels: formLabels(t),
        state,
        onSave: props.save,
        onDiscard: props.discard,
        flushStart: true,
      },
      h('p', { className: css.note }, t('description')),
      h('p', { className: css.note }, t('storageNote')),
      enabledRow(t, state.autoRecallEnabled, disabled, props.edit, props.resetField),
      numberRow(t, state.autoRecallLimit, disabled, 'autoRecallLimit', 'plugin-config-memory-recall-limit',
        'limit', 'limitHint', true, props.edit, props.resetField),
      numberRow(t, state.autoRecallMinScore, disabled, 'autoRecallMinScore', 'plugin-config-memory-recall-min-score',
        'minScore', 'minScoreHint', false, props.edit, props.resetField),
      numberRow(t, state.autoRecallMaxChars, disabled, 'autoRecallMaxChars', 'plugin-config-memory-recall-max-chars',
        'maxChars', 'maxCharsHint', true, props.edit, props.resetField),
      numberRow(t, state.toolLimit, disabled, 'toolLimit', 'plugin-config-memory-tool-limit',
        'toolLimit', 'toolLimitHint', true, props.edit, props.resetField),
      numberRow(t, state.toolMinScore, disabled, 'toolMinScore', 'plugin-config-memory-tool-min-score',
        'toolMinScore', 'toolMinScoreHint', false, props.edit, props.resetField))
    }

    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'memory-pgvector: dictionaries')
        const controller = new MemoryCardController(ctx.configForms.get(ENTRY_ID))
        ctx.effect(() => () => controller.dispose(), 'memory-pgvector: form subscription')
        const face = () => controller.inject()
        ctx.effect(() => ctx.configForms.whileServed([ENTRY_ID], () => ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: ENTRY_ID,
          order: 50,
          label: () => t('title'),
          locale: NS,
          inject: face,
        }, MemoryCard))), 'memory-pgvector: settings section')
        ctx.effect(() => ctx.configForms.whileServed([ENTRY_ID], () => ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: ROW_CONFIG_KEY,
          locale: NS,
          inject: face,
        }, MemoryCard))), 'memory-pgvector: row configuration page')
      },
    }
  },
})
