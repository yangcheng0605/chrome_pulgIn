<template>
  <section ref="workbenchRoot" class="digital-workbench"
    :class="{ 'conversation-open': selected || awaitingVoiceConversation }">
    <template v-if="!selected && !awaitingVoiceConversation">
      <header class="workbench-tabs">
        <a-button type="text" class="list-tab" :class="{ chosen: tab === 'active' }" @click="selectTab('active')">{{
          t('workbench.active') }}</a-button>
        <a-button v-if="!voiceOnly" type="text" class="list-tab" :class="{ chosen: tab === 'history' }" @click="selectTab('history')">{{
          t('workbench.history') }}</a-button>
        <div class="tab-actions">
          <a-button class="tool" type="text" :aria-label="t('workbench.sort')" :aria-pressed="sort === 'asc'"
            @click="toggleSort">
            <SortAscendingOutlined v-if="sort === 'asc'" />
            <SortDescendingOutlined v-else />
          </a-button>
          <a-button class="tool" type="text" :aria-label="t('workbench.filterTitle')" @click="openFilter">
            <FilterOutlined />
          </a-button>
        </div>
      </header>
      <div ref="listViewport" class="conversation-list-scroll" :class="{ 'active-list': tab === 'active' }">
        <ConversationList :tab="tab" :voice-status="phoneStatus" :active-snapshot-failed="snapshotFailed"
          :active-snapshot-loaded="voiceOnly || snapshotLoaded" :visible-active-items="activeItems"
          :history="historyItems" :failed="historyFailed" @refresh-active="snapshotFailed && refreshActive()"
          @start-voice="$emit('retry')" @load-history="loadHistory" @open-active="openActive"
          @open-history="openConversation($event, true)" />
      </div>
      <a-drawer root-class-name="filter-drawer" :open="filterOpen" placement="right" width="85%" :closable="false"
        :get-container="false" :autofocus="false" :push="false" destroy-on-close
        :root-style="{ position: 'absolute', zIndex: 25 }" :body-style="{ padding: 0 }" @close="filterOpen = false">
        <form class="filter-sheet" :aria-label="t('workbench.filterTitle')" @submit.prevent="apply">
          <header>
            <strong>{{ t('workbench.filterTitle') }}</strong>
            <a-button type="text" class="filter-close" :aria-label="t('workbench.close')" @click="filterOpen = false">
              <CloseOutlined />
            </a-button>
          </header>
          <label>
            {{ t('workbench.filterTime') }}
            <a-range-picker v-model:value="filter.dateRange" format="YYYY-MM-DD" value-format="YYYY-MM-DD"
              :placeholder="[t('workbench.filterDates.start'), t('workbench.filterDates.end')]" :presets="datePresets()"
              :get-popup-container="popupContainer" popup-class-name="omni-filter-dates" :input-read-only="true"
              :aria-label="t('workbench.filterTime')" />
          </label>
          <label>
            {{ t('workbench.customerName') }}
            <a-input v-model:value="filter.customer_name" :placeholder="t('workbench.filterDates.customerPlaceholder')"
              :maxlength="100" />
          </label>
          <label>
            WhatsApp
            <a-input v-model:value="filter.whats_app_phone"
              :placeholder="t('workbench.filterDates.whatsappPlaceholder')" :maxlength="100" />
          </label>
          <label>
            {{ t('workbench.markStatus') }}
            <a-select v-model:value="filter.marked" allow-clear :placeholder="t('workbench.markStatus')"
              :get-popup-container="popupContainer" :list-height="192" :aria-label="t('workbench.markStatus')"
              :options="[{ value: '1', label: t('workbench.marked') }, { value: '2', label: t('workbench.unmarked') }]" />
          </label>
          <footer>
            <a-button type="text" @click="resetFilter">{{ t('workbench.reset') }}</a-button>
            <a-button type="text" html-type="submit" class="apply-filter" :disabled="datesInvalid">{{
              t('workbench.apply') }}</a-button>
          </footer>
        </form>
      </a-drawer>
    </template>

    <template v-else>
      <header class="chat-heading">
        <WorkbenchBackButton :label="t('workbench.back')" @click="goBack" />
        <div class="chat-customer">
          <div class="chat-customer-name">
            <strong>{{ selected?.customer_name || ((matchingCall || awaitingVoiceConversation) && voiceCall.caller) ||
              t('workbench.unknownCustomer') }}</strong>
            <img v-if="channelIcons[headerChannel]" :src="channelIcons[headerChannel]"
              :alt="getChannelName(headerChannel, t)" />
          </div>
          <span v-if="selected?.skillset_name">{{ t('workbench.skillset') }}: {{ selected.skillset_name }}</span>
        </div>
        <ConversationPanels v-if="selected" :key="quoteScope" :api="api.conversation" :conversation="selected"
          :whatsapp-window="whatsappWindow" :visible="visible" :show-actions="!selected.isHistoryConversation"
          :pane="pane" :change-pane="switchPane">
          <template #customer>
            <ConversationCustomer ref="customer" class="drawer-customer" :api="api.customers"
              :tenant-id="user.defaultTenantId" :conversation="selected" :readonly="!connected || !customerPhoneAllowed"
              :has-phone-seat="hasCustomerPhoneSeat && customerPhoneAllowed"
              :can-dial-phone="canDialCustomerPhone && customerPhoneAllowed && visible"
              :dial-phone="dialSelectedCustomerPhone" @updated="refreshActive" />
          </template>
          <template #details>
            <ConversationDetails ref="details" :api="api.conversation" :tenant-id="user.defaultTenantId"
              :agent-id="user.id" :conversation="selected" :connected="connected" :readonly="!canEditDetails"
              :save="writeDetails" />
          </template>
          <template #actions>
            <a-button type="text" class="session-action" :disabled="!canTransfer"
              :title="!canTransfer ? t('workbench.actionUnavailable') : undefined"
              @click="runAction(() => transferOpen = true)">
              <span class="session-action-icon" aria-hidden="true"><img :src="transferActionIcon" alt="" /></span>
              <span class="session-action-label">{{ t('workbench.transfer') }}</span>
            </a-button>
            <a-button v-if="matchingCall && showSupervisedTransfer" type="text"
              class="session-action supervised-transfer-action" :disabled="!canSupervisedTransfer"
              :title="!canSupervisedTransfer ? t('workbench.actionUnavailable') : undefined"
              @click="runAction(() => emit('supervised-transfer'))">
              <span class="session-action-icon" aria-hidden="true"><img :src="supervisedTransferIcon" alt="" /></span>
              <span class="session-action-label">{{ t('workbench.supervisedTransfer') }}</span>
            </a-button>
            <a-button type="text" class="session-action" :disabled="!canManage"
              :title="!canManage ? t('workbench.actionUnavailable') : undefined" @click="runAction(mark)">
              <span class="session-action-icon" aria-hidden="true">
                <img :src="markActionIcon" :class="{ 'unmark-icon': isMarked }" alt="" />
              </span>
              <span class="session-action-label">{{ t(isMarked ? 'workbench.unmark' : 'workbench.markConversation')
                }}</span>
            </a-button>
            <a-button v-if="showSurvey || showSelectedVoiceSurvey" type="text" class="session-action"
              :disabled="!surveyAvailable" :aria-busy="surveyBusy"
              :title="!surveyAvailable ? t('workbench.actionUnavailable') : undefined"
              @click="runAction(requestSurvey)">
              <span class="session-action-icon" aria-hidden="true"><img :src="surveyActionIcon" alt="" /></span>
              <span class="session-action-label">{{ t('workbench.satisfactionSurvey') }}</span>
            </a-button>
            <a-button v-if="showCallback" type="text" class="session-action" :disabled="!canCreateCallback"
              :title="!canCreateCallback ? t('workbench.actionUnavailable') : undefined"
              @click="runAction(() => emit('create-callback'))">
              <span class="session-action-icon" aria-hidden="true">
                <FieldTimeOutlined />
              </span>
              <span class="session-action-label">{{ t('workbench.callbackTask') }}</span>
            </a-button>
            <a-button type="text" class="session-action end-conversation-action" :disabled="!canEnd"
              :title="!canEnd ? t('workbench.actionUnavailable') : undefined"
              @click="runAction(requestEndConversation)">
              <span class="session-action-icon action-icon-danger" aria-hidden="true"><img :src="endActionIcon"
                  alt="" /></span>
              <span class="session-action-label">{{ t('workbench.endConversation') }}</span>
            </a-button>
          </template>
        </ConversationPanels>
      </header>

      <div class="chat-content" :inert="pane !== 'messages'">
        <TranslationBar v-if="selected" :key="selected.conversation_id" :state="translation" />
        <div v-if="selected?.__voiceAcw" class="voice-acw-note">
          <span>{{ t('workbench.acwLabel') }}</span><time>{{ selected.__voiceAcwRemainingText }}</time>
        </div>
        <div class="transcript-region">
          <div class="transcript" ref="scroll" :style="transcriptBackground">
            <slot v-if="matchingCall || awaitingVoiceConversation" name="call-status" />
            <WorkbenchLoading v-if="awaitingVoiceConversation" />
            <div v-else-if="transcriptFailed && !transcript.loading" class="transcript-error" role="status">
              {{ t('workbench.failed') }}
              <a-button size="small" type="link" class="transcript-retry"
                @click="transcriptFailed && (transcriptFailed === 'latest' ? loadTranscript(true) : loadOlder())">{{
                  t('workbench.retry') }}</a-button>
            </div>
            <a-button v-else-if="transcript.hasMore && !transcript.loading" size="small" type="text" class="older"
              @click="loadOlder">{{ t('workbench.loadMore') }}</a-button>
            <WorkbenchLoading v-if="transcript.loading" />
            <p v-if="selected && !transcript.loading && !rows.length && !transcriptFailed" class="empty" role="status">
              {{ t('workbench.transcriptEmpty') }}
            </p>
            <article v-for="(row, index) in rows" :key="row.message_id || row.id || index" class="transcript-row"
              :class="{
                outbound: isSelfMessage(row),
                event: !!getCallPermissionResponse(row) || (row.method !== 'send' && row.method != null && !isSuggestion(row))
              }">
              <time>{{ formatMessageTime(row) }}</time>
              <AssistantSuggestion v-if="isSuggestion(row)" :content="row.content"
                :readonly="assistant.config.readonly || !assistant.config.available || !assistant.config.id || !selectedActive"
                :disabled="!assistant.canUse" :generating="assistant.requestState.busy"
                :busy="sendingSuggestion === row" @regenerate="openAssistantPrompt('regenerate')"
                @use="content => fillSuggestion(row, content)" @send="content => dispatchSuggestion(row, content)" />
              <p v-else-if="getCallPermissionResponse(row)" class="call-permission-reply"
                :class="getCallPermissionResponse(row)">
                {{ t(getCallPermissionResponse(row) === 'accept' ? 'workbench.whatsappCall.accepted' :
                'workbench.whatsappCall.rejected') }}
              </p>
              <p v-else-if="row.method && row.method !== 'send'" class="event-copy">{{ formatEvent(row, t) }}</p>
              <div v-else class="message-line">
                <div class="message-avatar" aria-hidden="true">
                  {{ getAvatarLabel(row, selected.customer_name, user.id, t('workbench.me')) }}
                </div>
                <div class="message-content">
                  <div class="bubble" :class="{ 'survey-bubble': isSurveyMessage(row) }">
                    <ReplyPreview v-if="quotes.has(row)" class="message-quote" :row="quotes.get(row)"
                      :customer-name="selected.customer_name || ''" :agent-id="user.id" :scope="quoteScope"
                      :wa-phone="selected.user_channel_id || selected.service_account || ''" :media-api="api.media" />
                    <EmailMessage v-if="row.message_type === 'email'" :row="row" :fetch-email="api.email.detail"
                      :tenant-id="user.defaultTenantId" :replyable="selectedActive && !isSelfMessage(row)"
                      :can-reply="canReplyEmail && !emailReply && !emailReplyLoading"
                      :modal-container="emailModalContainer"
                      @reply="(source, detail) => openEmailReply(source, detail, t)" />
                    <SurveyMessage v-else-if="isSurveyMessage(row)" :row="row" linkable />
                    <ViberMessage v-else-if="viberKind(row)" :kind="viberKind(row)" :row="row" :media-api="api.media"
                      :account="selected.user_channel_id || selected.service_account || ''"
                      :incoming="!isSelfMessage(row)" />
                    <StructuredMessage v-else-if="getStructuredMessageType(row)" :kind="getStructuredMessageType(row)"
                      :row="row" :media-api="api.media"
                      :wa-phone="selected.user_channel_id || selected.service_account || ''"
                      :service-account="selected.service_account || ''" :incoming="!isSelfMessage(row)" />
                    <TemplateMessage v-else-if="isTemplate(row)" :row="row" :media-api="api.media"
                      :wa-phone="selected.service_account || ''"
                      :carousel-account="selected.user_channel_id || selected.service_account || ''" />
                    <div v-else-if="row.message_type === 'call-summary'" class="call-summary">
                      <span>{{ t('workbench.callDuration') }}</span>
                      <strong>{{ formatDuration(row.message?.duration) }}</strong>
                      <PhoneOutlined aria-hidden="true" />
                    </div>
                    <template v-else-if="attachment(row)">
                      <DigitalAttachment :item="attachment(row)" :api="api.media" :audio-active="visible" />
                      <MessageText v-if="row.message?.text || row.message?.caption" :row="row" :conversation="selected"
                        :fallback="row.message?.caption" />
                    </template>
                    <MessageText v-else-if="!row.message_type || row.message_type === 'text'" :row="row"
                      :conversation="selected" :fallback="row.message?.caption || t('workbench.noMessage')" />
                    <span v-else>{{ t('workbench.unsupported') }}</span>
                    <TranslationMessage v-if="translation.displayEnabled" :state="translation" :row="row" />
                  </div>
                  <TranslationMessage v-if="translation.displayEnabled" actions :state="translation" :row="row" />
                  <MessageReactions :row="row" :conversation="selected" :self="isSelfMessage(row)" />
                  <span v-if="isSelfMessage(row) && row.status && row.message_type !== 'call-summary'" class="delivery"
                    :class="{ 'delivery-failed': row.status === 'failed' }">
                    {{ delivery(row.status) }}
                    <a-tooltip
                      v-if="row.status === 'failed' && typeof row.error_reason === 'string' && row.error_reason.trim()"
                      :title="row.error_reason" :trigger="['hover', 'focus']" :get-popup-container="popupContainer"
                      :overlay-style="{ maxWidth: 'min(300px, calc(100vw - 32px))' }"
                      :overlay-inner-style="{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }">
                      <button type="button" class="delivery-error-icon" :aria-label="row.error_reason">
                        <ExclamationCircleOutlined aria-hidden="true" />
                      </button>
                    </a-tooltip>
                  </span>
                </div>
              </div>
            </article>
          </div>
          <TemplatePicker v-if="templatesOpen" :key="templateKey" :api="api.templates" :media-api="api.media"
            :conversation="templateConversation" :send-entry="sendTemplate" :busy="sendBusy"
            :issue="templateIssue ? t('workbench.' + templateIssue) : ''" @close="closeTemplates" />
          <FaqPicker v-if="faqOpen" :key="faqKey" :api="api.faq" :initial-query="faqQuery" :preferences="faqPreferences"
            :set-autocomplete="setFaqAutocomplete" :reload-preferences="loadFaqPreferences" :busy="sendBusy"
            :issue="sendIssue ? t('workbench.' + sendIssue) : ''" :send-entry="sendFaqEntry" @choose="chooseFaq"
            @close="closeFaq" />
          <FaqSuggestions v-if="faqCount && !faqOpen && !templatesOpen" :count="faqCount" :busy="sendBusy"
            @open="openSuggestedFaq" @dismiss="dismissFaqSuggestions" />
        </div>

        <slot v-if="showVoiceFooter || awaitingVoiceConversation" name="call-footer"
          :can-switch="!!availableChannels.length" :switch-to-digital="showDigitalFooter" />
        <template v-else>
          <section v-if="selectedActive && sendChannel !== 'email' &&
            assistant.config.available && assistant.config.id && !assistant.config.readonly" class="assistant-toolbar"
            :aria-label="t('workbench.assistant.title')">
            <div class="assistant-toolbar-actions">
              <strong :title="assistant.config.name || t('workbench.assistant.title')">
                {{ assistant.config.name || t('workbench.assistant.title') }}
              </strong>
              <a-button type="text" class="assistant-action" :loading="assistant.requestState.busy"
                :disabled="!assistant.canUse || assistant.requestState.busy" :aria-label="assistantGenerateLabel"
                :title="assistantGenerateLabel" :aria-busy="assistant.requestState.busy"
                :aria-expanded="assistantPrompt === 'generate'" aria-haspopup="dialog"
                @click="openAssistantPrompt('generate')">
                <img v-if="!assistant.requestState.busy" class="assistant-generate-icon" :src="assistantGenerateIcon"
                  alt="" />
              </a-button>
              <a-button type="text" class="assistant-action" :disabled="!assistant.canUse"
                :aria-label="t(automaticAssistant ? 'workbench.assistant.pause' : 'workbench.assistant.resume')"
                :title="t(automaticAssistant ? 'workbench.assistant.pause' : 'workbench.assistant.resume')"
                @click="assistant.switchMode(automaticAssistant ? 'on-demand' : 'auto-push')">
                <PauseCircleOutlined v-if="automaticAssistant" />
                <PlayCircleOutlined v-else />
              </a-button>
            </div>
            <p v-if="assistant.requestState.issue" class="assistant-issue" role="alert">{{ assistantIssue }}</p>
            <p v-else-if="assistant.requestState.busy" class="assistant-wait" role="status">{{
              t('workbench.assistant.waiting') }}</p>
          </section>

          <form v-if="selectedActive && availableChannels.length" class="compose" @submit.prevent="sendText()">
            <div v-if="emojiOpen" class="composer-emoji-panel" :aria-label="t('workbench.emoji')">
              <button v-for="(emoji, index) in emojis" :key="index" type="button" :aria-label="emoji" @mousedown.prevent
                @click="insertEmoji(emoji)">{{ emoji }}</button>
            </div>
            <input ref="fileInput" type="file" hidden :accept="attachmentAccept" @change="fileSelected" />
            <ComposerTools :items="composerTools" :label="t('workbench.moreActions')">
              <template #channels>
                <ComposerContactMenu :api="api.sms" :customer-api="api.customers" :conversation="selected"
                  :tenant-id="user.defaultTenantId" :scope="composerContactKey" :is-current="composerContactsCurrent"
                  :channels="composerChannels" :selected-channel="composerChannel"
                  :disabled="!visible || !canReplyEmail || whatsappVoice.active || !!emailReply || emailReplyLoading"
                  :can-dial="canDialCustomerPhone && customerPhoneAllowed" :dial="dialComposerCustomer"
                  :open-email="openComposerContactEmail" @open="closeComposerTools" @select="switchChannel" />
                <WhatsappCallingControl v-if="sendChannel === 'whatsapp'" :conversation="whatsappCallingConversation"
                  :tenant-id="user.defaultTenantId" :agent-id="user.id" :connected="whatsappCallingConnected"
                  :disabled="whatsappCallingDisabled" :can-call="canDialWhatsapp" :customer-api="api.customers"
                  :get-session="api.conversation.getWhatsappSession" :send-invitation="sendWhatsappInvitation"
                  :place-call="dialWhatsapp" :refresh-version="whatsappCallingRefresh" @open="openWhatsappCalling"
                  @notice="whatsappCallingNotice" />
              </template>
              <template #faq>
                <a-button type="text" class="composer-action composer-faq" :aria-expanded="faqOpen"
                  :aria-label="t('workbench.faqTitle')" :title="t('workbench.faqTitle')" :disabled="!canFaq || sendBusy"
                  @click="toggleFaq()">FAQ</a-button>
              </template>
              <template #emoji>
                <a-button type="text" class="composer-action emoji-action" :aria-expanded="emojiOpen"
                  :aria-label="t('workbench.emoji')" :title="t('workbench.emoji')" :disabled="!canSend || sendBusy"
                  @mousedown.prevent @click="toggleEmoji"><i class="composer-glyph glyph-emoji"
                    aria-hidden="true" /></a-button>
              </template>
              <template #file>
                <a-button type="text" class="composer-action" :aria-label="t('workbench.sendFile')"
                  :title="t('workbench.sendFile')" :disabled="!canUploadAttachment || sendBusy"
                  @click="openComposerFile">
                  <i class="composer-glyph glyph-folder" aria-hidden="true" />
                </a-button>
              </template>
              <template #template>
                <a-button type="text" class="composer-action" :aria-expanded="templatesOpen"
                  :aria-label="t('workbench.sendTemplate')" :title="t('workbench.sendTemplate')"
                  :disabled="!canTemplate || sendBusy" @click="toggleTemplates">
                  <i class="composer-glyph glyph-template" aria-hidden="true" />
                </a-button>
              </template>
              <template #record>
                <a-button type="text" class="composer-action voice-reply-action"
                  :aria-label="t('workbench.voiceReply.record')"
                  :title="voiceWindowHint || t('workbench.voiceReply.record')" :disabled="whatsappVoice.disabled"
                  @click="startVoiceReply">
                  <AudioOutlined />
                </a-button>
              </template>
              <template #voice-retry>
                <a-button type="link" class="composer-action composer-retry" @click="whatsappVoice.refreshWindow()">
                  {{ t('workbench.retry') }}
                </a-button>
              </template>
              <template #voice>
                <a-button type="text" class="composer-action channel-switch" @click="showVoiceControls">
                  <RetweetOutlined />{{ t('workbench.switchVoice') }}
                </a-button>
              </template>
              <template #format>
                <a-tooltip placement="top" :title="canSend && !sendBusy ? formatToggleLabel : ''">
                  <a-button type="text" class="composer-action format-action" :aria-pressed="formatToolbar"
                    :aria-label="formatToggleLabel" :disabled="!canSend || sendBusy" @mousedown.prevent
                    @click="toggleFormatToolbar">
                    <svg class="format-glyph" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3.2 19 8.8 5h1.7l5.4 14M5.3 13.8h8.2" />
                      <path class="format-glyph-mask" d="m10.2 20.2 1.2-4 6.8-6.8 2.9 2.9-6.8 6.8-4.1 1.1Z" />
                      <path d="m10.2 20.2 1.2-4 6.8-6.8 2.9 2.9-6.8 6.8-4.1 1.1ZM11.4 16.2l2.9 2.9M17.2 10.4l2.9 2.9" />
                    </svg>
                  </a-button>
                </a-tooltip>
              </template>
              <template #trailing>
                <label v-if="showTranslationSwitch" class="translate-send" :title="sendTranslationLabel">
                  <span>{{ t('workbench.translation.translate') }}</span>
                  <a-switch v-model:checked="translateSend" size="small"
                    :disabled="sendBusy || (!canSendTranslation && !translateSend)"
                    :aria-label="sendTranslationLabel" />
                </label>
              </template>
            </ComposerTools>
            <a-button v-if="sendChannel === 'email'" class="open-email-composer" type="primary" html-type="button"
              :loading="emailReplyLoading" :disabled="!canReplyEmail || !!emailReply" @click="openEmailFromComposer(t)">
              <MailOutlined />{{ t('workbench.emailDraft.reply') }}
            </a-button>
            <ul v-if="attachments.length && sendChannel !== 'email'" class="attachment-list">
              <li v-for="(file, index) in attachments" :key="index">
                <img v-if="!file.name && file.url" :src="file.url" alt="" />
                {{ file.name || t('workbench.faqDraftImage') }} <button type="button" :disabled="sendBusy"
                  @click="removeFile(index)" :aria-label="t('workbench.removeAttachment')">×</button>
              </li>
            </ul>
            <p v-if="sendIssue && !faqOpen" :role="sendIssue === 'whatsappCall.inviteSubmitted' ? 'status' : 'alert'">
              {{ t('workbench.' + sendIssue) }}
            </p>
            <div v-if="sendChannel !== 'email'" :key="selected.conversation_id" class="compose-input notranslate"
              translate="no">
              <WhatsappFormatInput v-if="whatsappFormat" v-model:value="draft" ref="draftInput"
                :toolbar-visible="formatToolbar" :disabled="!canSend || sendBusy" @keydown="shortcuts.keydown"
                @keyup="shortcuts.keyup" @compositionstart="shortcuts.compositionStart"
                @compositionend="shortcuts.compositionEnd" @blur="shortcuts.reset" />
              <a-textarea v-else v-model:value="draft" ref="draftInput" :auto-size="{ minRows: 1, maxRows: 4 }"
                :aria-label="t('workbench.inputMessage')" :placeholder="t('workbench.inputMessage')"
                :disabled="!canSend || sendBusy" @keydown="shortcuts.keydown" @keyup="shortcuts.keyup"
                @compositionstart="shortcuts.compositionStart" @compositionend="shortcuts.compositionEnd"
                @blur="shortcuts.reset" />
              <a-button type="text" class="compose-send" html-type="submit" :aria-busy="sendBusy" :disabled="!canSend || (translateSend && !canSendTranslation) ||
                sendBusy || (!draft.trim() && (!attachments.length || sendChannel === 'email'))">
                {{ t(sendBusy ? 'workbench.sending' : 'workbench.send') }}
              </a-button>
            </div>
          </form>
          <p v-else-if="selected?.isHistoryConversation" class="read-only">{{ t('workbench.historyReadonly') }}</p>
          <VoiceReplyComposer v-if="whatsappVoice.eligible" ref="voiceComposer" :scope="whatsappVoice.scope"
            :disabled="whatsappVoice.disabled" :upload="whatsappVoice.upload" :send="whatsappVoice.send"
            @active-change="whatsappVoice.setActive" @submit-start="whatsappVoice.beginSubmit"
            @send-invalidate="whatsappVoice.invalidateAttempt" />
        </template>
      </div>
      <EndConversationConfirm v-if="endOpen" :conversation="selected" :busy="endBusy" :summary="assistant.summary"
        @cancel="endOpen = false" @confirm="endConversation" @generate-summary="assistant.requestSummary" />
      <TransferConversation v-if="transferOpen && canTransfer" :key="selected.conversation_id"
        :fetch-skillsets="api.getDigitalSkillsets" :fetch-agents="fetchReadyAgents" :submit="submitTransfer"
        @cancel="transferOpen = false" />
    </template>
    <EmailComposer v-if="emailReply" :key="emailReply.key" :reply="emailReply" :api="api.email"
      :owner="String(user.defaultTenantId) + ':' + String(user.id)" :tenant-id="user.defaultTenantId"
      :disabled="!canReplyEmail" :dispatch="dispatchEmail" :container="emailModalContainer" @close="closeEmailReply" />
    <a-modal v-if="assistantPrompt" :open="true" :title="t('workbench.assistant.' + assistantPrompt)"
      :get-container="emailModalContainer" width="calc(100% - 24px)" :style="{ maxWidth: '360px' }" centered
      :footer="null" :closable="false" @cancel="closeAssistantPrompt">
      <form class="assistant-prompt-form" @submit.prevent="submitAssistantPrompt">
        <label>
          {{ t('workbench.assistant.prompt') }}
          <a-textarea v-model:value="assistantPromptText" :rows="3" />
        </label>
        <p v-if="assistantIssue" class="assistant-issue" role="alert">{{ assistantIssue }}</p>
        <footer>
          <a-button html-type="button" @click="closeAssistantPrompt">{{ t('workbench.cancel') }}</a-button>
          <a-button type="primary" html-type="submit" :disabled="!assistant.canUse || !assistantPromptText.trim()">
            {{ t('workbench.assistant.generate') }}
          </a-button>
        </footer>
      </form>
    </a-modal>
  </section>
</template>

<script setup>
import { computed, inject, nextTick, onBeforeUnmount, provide, reactive, ref, shallowRef, toRef, watch } from 'vue';
import dayjs from 'dayjs';
import {
  ExclamationCircleOutlined, FilterOutlined, SortAscendingOutlined, SortDescendingOutlined,
  CloseOutlined, FieldTimeOutlined,
  AudioOutlined, MailOutlined, PauseCircleOutlined, PlayCircleOutlined, RetweetOutlined,
  PhoneOutlined
} from '@ant-design/icons-vue';
import i18n from '../i18n_config';
import assistantGenerateIcon from '../assets/assistant-generate.svg';
import transferActionIcon from '../assets/session-transfer.svg';
import supervisedTransferIcon from '../assets/session-supervised-transfer.svg';
import markActionIcon from '../assets/session-mark.svg';
import surveyActionIcon from '../assets/satisfaction.svg';
import endActionIcon from '../assets/session-ended.svg';
import ConversationList from './ConversationList.vue';
import ConversationCustomer from '../customers/ConversationCustomer.vue';
import ConversationPanels from '../conversation/ConversationPanels.vue';
import ConversationDetails from '../conversation/ConversationDetails.vue';
import EndConversationConfirm from '../conversation/EndConversationConfirm.vue';
import MessageText from '../conversation/MessageText.vue';
import DigitalAttachment from '../conversation/DigitalAttachment.vue';
import EmailMessage from '../conversation/EmailMessage.vue';
import EmailComposer from '../conversation/EmailComposer.vue';
import ComposerContactMenu from '../conversation/ComposerContactMenu.vue';
import ComposerTools from '../conversation/ComposerTools.vue';
import AssistantSuggestion from '../conversation/AssistantSuggestion.vue';
import WhatsappFormatInput from '../conversation/WhatsappFormatInput.vue';
import { useWhatsappFormatPreference } from '../conversation/useWhatsappFormatPreference';
import VoiceReplyComposer from '../conversation/VoiceReplyComposer.vue';
import WhatsappCallingControl from '../conversation/WhatsappCallingControl.vue';
import StructuredMessage from '../conversation/StructuredMessage.vue';
import ReplyPreview from '../conversation/ReplyPreview.vue';
import MessageReactions from '../conversation/MessageReactions.vue';
import SurveyMessage from '../conversation/SurveyMessage.vue';
import emojiData from '../conversation/utils/emoji.json';
import FaqPicker from '../conversation/FaqPicker.vue';
import FaqSuggestions from '../conversation/FaqSuggestions.vue';
import TemplateMessage from '../conversation/TemplateMessage.vue';
import ViberMessage from '../conversation/ViberMessage.vue';
import TemplatePicker from '../conversation/TemplatePicker.vue';
import TransferConversation from '../conversation/TransferConversation.vue';
import TranslationBar from '../conversation/TranslationBar.vue';
import TranslationMessage from '../conversation/TranslationMessage.vue';
import WorkbenchBackButton from '../components/WorkbenchBackButton.vue';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import activeModule from '../conversation/utils/active';
import assistantModule from '../conversation/utils/assistant';
import {
  formatDuration, formatEvent, formatMessageTime, getAvatarLabel, getCallPermissionResponse, getChannel,
  getStructuredMessageType, getTemplateComponents, isSelfMessage, isSurveyMessage, toCarouselDisplayCards
} from '../conversation/utils/display';
import channelIcons, { getChannelName } from '../conversation/utils/channelIcons';
import { createFaqSuggestions } from '../conversation/utils/faq';
import { adjacentConversation, createComposerShortcuts } from '../conversation/utils/composerShortcuts';
import { composerContactScope } from '../conversation/utils/composerContacts';
import { attachmentViewActiveKey } from '../conversation/utils/attachmentView';
import { quotedMessage, replyScope } from '../conversation/utils/reply';
import { getViberMessageType, isViberMessage } from '../conversation/utils/viberMessage';
import { omniMessageFilename, omniMessageUrl } from '../shared/utils/chat/omniMessageMedia.mjs';

const props = defineProps({
  api: Object, user: Object, preferenceOrigin: String, backgroundUrl: String,
  connected: Boolean, phoneStatus: String, showCallback: Boolean, canCreateCallback: Boolean, canDialWhatsapp: Boolean, visible: Boolean,
  hasCustomerPhoneSeat: Boolean, canDialCustomerPhone: Boolean, dialCustomerPhone: Function, voiceCall: Object,
  pendingCall: Boolean, voiceOnly: Boolean, showVoiceSurvey: Boolean, canVoiceSurvey: Boolean,
  showSupervisedTransfer: Boolean, canSupervisedTransfer: Boolean,
});
provide(attachmentViewActiveKey, toRef(props, 'visible'));
const transcriptBackground = computed(() => ({
  backgroundImage: props.backgroundUrl ? `url(${JSON.stringify(props.backgroundUrl)})` : '',
}));
const emit = defineEmits(['retry', 'open-task', 'create-callback', 'leave-pending-call', 'voice-survey', 'supervised-transfer']);
const { t, te } = i18n.global;
const { tab, sort, filters, pane, selected, snapshotLoaded, snapshotFailed, snapshotPending, historyItems, historyFailed, transcript,
  transcriptFailed, activeItems, endBusy, endOpen, sendBusy, sendIssue, sendChannel, draft,
  emailReply, emailReplyLoading, canReplyEmail, closeEmailReply, openEmailReply, openEmailFromComposer,
  openContactEmail, canUseComposerContacts, dispatchEmail,
  attachments, attachmentAccept, canUploadAttachment, uploadAttachment,
  canSend, canEditDetails, selectedActive, availableChannels, isMarked,
  composerChannels, composerChannel, selectComposerChannel,
  translation, translateSend, showTranslationSwitch, canSendTranslation,
  assistant, useSuggestion, sendSuggestion,
  whatsappFormat, whatsappVoice, whatsappWindow,
  whatsappCallingConversation, whatsappCallingConnected, whatsappCallingDisabled, whatsappCallingRefresh,
  sendWhatsappInvitation, dialWhatsapp, whatsappCallingNotice,
  templatesOpen, templateConversation, templateKey, canTemplate, templateIssue,
  openTemplates, closeTemplates, sendTemplate,
  canFaq, faqPreferences, loadFaqPreferences, setFaqAutocomplete, applyFaqDraft, sendFaq,
  canManage, canEnd, requestEndConversation, canTransfer, transferOpen, submitTransfer,
  showSurvey, canSurvey, surveyBusy, sendManualSurvey,
  selectTab, refreshActive, loadHistory, applyFilter, toggleSort, openConversation, loadTranscript,
  back, showPane, writeDetails, mark, endConversation, sendText,
} = inject('omniDigitalWorkbench');
const matchingCall = computed(() => props.voiceCall?.phase === 'active' && props.voiceCall.conversationId &&
  selected.value && !selected.value.isHistoryConversation && !selected.value.__voiceEnded && !selected.value.__voiceAcwEnded &&
  String(props.voiceCall.conversationId) === String(selected.value.conversation_id));
const awaitingVoiceConversation = computed(() => props.pendingCall && props.voiceCall?.phase === 'active');
const headerChannel = computed(() => selected.value ? getChannel(selected.value) : 'voice');
const showSelectedVoiceSurvey = computed(() => matchingCall.value && props.showVoiceSurvey);
const surveyAvailable = computed(() => showSelectedVoiceSurvey.value ? props.canVoiceSurvey : canSurvey.value);
function requestSurvey() {
  if (!surveyAvailable.value) return;
  if (showSelectedVoiceSurvey.value) emit('voice-survey');
  else sendManualSurvey();
}
const voiceFooter = ref(false);
const showVoiceFooter = computed(() => matchingCall.value && (voiceFooter.value || !availableChannels.value.length));
watch(matchingCall, matches => { voiceFooter.value = !!matches; }, { immediate: true });
function showDigitalFooter() { voiceFooter.value = false; }
async function showVoiceControls() {
  const id = selected.value?.conversation_id;
  if (!await confirmVoiceLeave() || !matchingCall.value || selected.value?.conversation_id !== id) return;
  closeComposerTools();
  voiceFooter.value = true;
}
const fetchReadyAgents = skillset => props.api.getAvailableAgents(skillset, 'ready');
const customerPhoneAllowed = computed(() => ![true, 1, 'true', '1'].includes(selected.value?.anonymous));
const composerContactKey = computed(() => composerContactScope(
  selected.value || {}, props.user.defaultTenantId, props.user.id));
const composerContactsCurrent = scope => props.visible && scope === composerContactKey.value && canUseComposerContacts();
const openComposerContactEmail = (address, scope) => composerContactsCurrent(scope) && openContactEmail(address);

function dialSelectedCustomerPhone(target, isCurrent, sourcePane = 'customer') {
  const conversation = selected.value;
  if (!conversation) return false;
  const id = String(conversation.conversation_id || '');
  const historical = !!conversation.isHistoryConversation || !!conversation.__voiceAcwEnded;
  const current = () => props.visible && props.connected && props.canDialCustomerPhone && customerPhoneAllowed.value && pane.value === sourcePane &&
    String(selected.value?.conversation_id || '') === id &&
    (!!selected.value?.isHistoryConversation || !!selected.value?.__voiceAcwEnded) === historical &&
    (historical || selectedActive.value) && isCurrent();
  if (!current() || !props.dialCustomerPhone) return false;
  return props.dialCustomerPhone(target, historical ? '' : id, current);
}
const dialComposerCustomer = (target, isCurrent) => dialSelectedCustomerPhone(target, isCurrent, 'messages');

function openActive(item) {
  if (item.__itemType === 'task') emit('open-task', item);
  else openConversation(item);
}

const workbenchRoot = ref(null), details = ref(null), customer = ref(null), scroll = ref(null), fileInput = ref(null), draftInput = ref(null);
const listViewport = ref(null);
const listScrollPositions = { active: 0, history: 0 };
const listVisible = computed(() => props.visible && !selected.value && !awaitingVoiceConversation.value);
const listReady = computed(() => tab.value === 'active' ? props.voiceOnly || snapshotLoaded.value : historyItems.value.page > 0);
let restoreListScroll = false;
let clampedActiveScrollTop;

function rememberListScroll(listTab) {
  const position = listViewport.value?.scrollTop;
  const movedWhileWaiting = clampedActiveScrollTop !== undefined && position !== clampedActiveScrollTop;
  if (position !== undefined && (!restoreListScroll || movedWhileWaiting)) {
    listScrollPositions[listTab] = position;
  }
}

watch([tab, listVisible], ([, shown], [previousTab, wasShown]) => {
  if (wasShown) rememberListScroll(previousTab);
  clampedActiveScrollTop = undefined;
  restoreListScroll = shown;
}, { flush: 'sync' });
watch(snapshotLoaded, (loaded, wasLoaded) => {
  if (loaded || !wasLoaded || tab.value !== 'active' || !listVisible.value) return;
  // Disconnect clears the rows before the next snapshot can restore the scroll position.
  rememberListScroll('active');
  clampedActiveScrollTop = undefined;
  restoreListScroll = true;
}, { flush: 'sync' });
watch([tab, listVisible, listViewport, listReady, historyItems, historyFailed, snapshotPending], async () => {
  if (!restoreListScroll) return;
  // Let the parent v-show directive reveal the scroll container before setting scrollTop.
  await nextTick();
  const viewport = listViewport.value;
  if (!restoreListScroll || !listVisible.value || !listReady.value || !viewport) return;
  const position = listScrollPositions[tab.value];
  // Reentering history starts a fresh query, so the saved position can require more pages.
  if (tab.value === 'history' && position > viewport.scrollHeight - viewport.clientHeight && historyItems.value.hasMore) {
    if (!historyItems.value.loading && !historyFailed.value) void loadHistory();
    return;
  }
  // A shorter cached list can briefly clamp the return position while a fresh snapshot is in flight.
  if (clampedActiveScrollTop === undefined || viewport.scrollTop === clampedActiveScrollTop) {
    viewport.scrollTop = position;
    if (tab.value === 'active' && snapshotPending.value && viewport.scrollTop < position) {
      clampedActiveScrollTop = viewport.scrollTop;
      return;
    }
  }
  clampedActiveScrollTop = undefined;
  restoreListScroll = false;
}, { flush: 'post' });
watch([sort, () => filters.value.history], () => {
  listScrollPositions.history = 0;
  if (tab.value === 'history' && listVisible.value && listViewport.value) listViewport.value.scrollTop = 0;
});

const shortcuts = createComposerShortcuts({
  canSend: () => props.visible && pane.value === 'messages' && canSend.value && !sendBusy.value && !whatsappVoice.active &&
    (!translateSend.value || canSendTranslation.value) && !!(draft.value.trim() || attachments.value.length),
  send: sendText,
  navigate: navigateConversation,
  sendOriginalAndNext,
  acceptSuggestion: fillLatestSuggestion,
});
let switchingConversation = false;
watch([() => selected.value?.conversation_id, sendChannel, () => props.visible], shortcuts.reset);
onBeforeUnmount(shortcuts.reset);
const voiceComposer = ref(null), emojiOpen = ref(false);
const { visible: formatToolbar, toggle: toggleFormatToolbar } = useWhatsappFormatPreference(() => ({
  origin: props.preferenceOrigin, tenantId: props.user.defaultTenantId, agentId: props.user.id,
}));
const formatToggleLabel = computed(() => t(formatToolbar.value
  ? 'workbench.formatting.hide-format-options' : 'workbench.formatting.show-format-options'));
const composerTools = computed(() => [
  'channels', 'faq',
  ...(sendChannel.value !== 'email' ? ['emoji', 'file'] : []),
  ...(sendChannel.value === 'whatsapp' ? ['template'] : []),
  ...(whatsappVoice.eligible && !whatsappVoice.active ? ['record'] : []),
  ...(whatsappVoice.eligible && whatsappVoice.windowState.status === 'failed' ? ['voice-retry'] : []),
  ...(whatsappFormat.value ? ['format'] : []),
  ...(matchingCall.value ? ['voice'] : []),
]);
const sendTranslationLabel = computed(() => t('workbench.translation.sendMode', {
  language: translation.languageLabel(translation.customerLanguage),
}));
const emojis = emojiData.flatMap(group => group.datas.map(item => item.emoji));
const voiceWindowHint = computed(() => {
  const { status } = whatsappVoice.windowState;
  return ['closed', 'failed', 'loading'].includes(status) ? t('workbench.whatsappWindow.' + status) : '';
});

function startVoiceReply() {
  if (whatsappVoice.disabled) return;
  closeFaq();
  closeTemplates();
  emojiOpen.value = false;
  voiceComposer.value?.start();
}

function closeComposerTools() {
  closeFaq();
  closeTemplates();
  emojiOpen.value = false;
}

function openWhatsappCalling() {
  closeComposerTools();
  if (sendIssue.value.startsWith('whatsappCall.')) whatsappCallingNotice('');
}

async function confirmVoiceLeave() {
  return !whatsappVoice.active || await voiceComposer.value?.confirmDiscard() === true;
}

async function switchChannel(value) {
  const scope = composerContactKey.value;
  if (value === composerChannel.value || !await confirmVoiceLeave() || !composerContactsCurrent(scope)) return;
  selectComposerChannel(value);
  if (sendIssue.value.startsWith('whatsappCall.')) whatsappCallingNotice('');
}

function openComposerFile() {
  closeComposerTools();
  fileInput.value?.click();
}

function toggleEmoji() {
  const next = !emojiOpen.value;
  closeFaq();
  closeTemplates();
  emojiOpen.value = next;
}

async function insertEmoji(emoji) {
  if (!canSend.value || sendBusy.value) return;
  if (whatsappFormat.value) {
    draftInput.value?.insertText(emoji);
    return;
  }
  const input = workbenchRoot.value?.querySelector('.compose-input textarea');
  if (!input) return;
  const start = input.selectionStart, end = input.selectionEnd;
  draft.value = draft.value.slice(0, start) + emoji + draft.value.slice(end);
  await nextTick();
  input.focus();
  input.setSelectionRange(start + emoji.length, start + emoji.length);
}

onBeforeUnmount(() => whatsappVoice.setActive(false));
watch([() => selected.value?.conversation_id, sendChannel], () => { emojiOpen.value = false; });
watch(voiceComposer, component => { if (!component) whatsappVoice.setActive(false); });
defineExpose({ confirmVoiceLeave: confirmWorkbenchLeave });
const emailModalContainer = () => workbenchRoot.value?.closest('.workbench') || document.body;
const { isSuggestion } = assistantModule;
const assistantPrompt = ref(''), assistantPromptText = ref('');
const automaticAssistant = computed(() => assistant.config.mode === 'auto-push');
const assistantIssue = computed(() => assistant.requestState.issue ? t('workbench.assistant.' + assistant.requestState.issue) : '');
const assistantGenerateLabel = computed(() => t(assistant.requestState.busy
  ? 'workbench.assistant.generating' : 'workbench.assistant.generate'));

function openAssistantPrompt(value) {
  if (assistant.canUse && !assistant.requestState.busy) assistantPrompt.value = value;
}
function closeAssistantPrompt() {
  assistantPrompt.value = '';
  assistantPromptText.value = '';
}
function submitAssistantPrompt() {
  if (assistant.generate(assistantPromptText.value)) closeAssistantPrompt();
}
function fillSuggestion(row, content) {
  if (useSuggestion(row, content)) {
    closeFaq();
    closeTemplates();
    nextTick(() => draftInput.value?.focus({ preventScroll: true }));
  }
}
const sendingSuggestion = shallowRef(null);
async function dispatchSuggestion(row, content) {
  if (sendingSuggestion.value) return;
  sendingSuggestion.value = row;
  try {
    if (await sendSuggestion(row, content)) await nextTick(() => draftInput.value?.focus({ preventScroll: true }));
  } finally {
    sendingSuggestion.value = null;
  }
}
function fillLatestSuggestion() {
  if (sendBusy.value || !assistant.canUse) return;
  const items = rows.value;
  for (let index = items.length - 1; index > 0; index--) {
    const row = items[index];
    const previous = items[index - 1];
    const visitor = previous.chat_type == null
      ? ['visitor', 'customer', 'contact', 'user'].includes(String(previous.role || '').toLowerCase())
      : Number(previous.chat_type) === 1;
    if (isSuggestion(row) && visitor && previous.message_type === 'text') {
      fillSuggestion(row, row.content);
      return;
    }
  }
}
watch([() => selected.value?.conversation_id, () => assistant.canUse], closeAssistantPrompt);
const faqOpen = ref(false), faqQuery = ref(''), faqCount = ref(0);
const faqKey = computed(() => JSON.stringify([selected.value?.conversation_id, sendChannel.value]));
let faqRevision = 0;
watch([faqOpen, faqKey], () => faqRevision++, { flush: 'sync' });
let suppressedFaqDraft;
const suggestions = createFaqSuggestions({
  api: props.api.faq,
  getContext: () => ({
    conversationId: faqKey.value,
    draft: draft.value,
    enabled: faqPreferences.enabled,
    available: canFaq.value && !sendBusy.value && !faqOpen.value && !templatesOpen.value &&
      draft.value !== suppressedFaqDraft,
  }),
  onChange: (items, count) => { faqCount.value = items.length ? count : 0; },
});

function dismissFaqSuggestions() {
  suppressedFaqDraft = draft.value;
  suggestions.dismiss();
}
function closeFaq() {
  if (faqOpen.value) sendIssue.value = '';
  faqOpen.value = false;
  dismissFaqSuggestions();
}
function openFaq(query) {
  emojiOpen.value = false;
  if (!canFaq.value || sendBusy.value) return;
  closeTemplates();
  sendIssue.value = '';
  faqQuery.value = query;
  faqOpen.value = true;
}
function toggleFaq() { if (faqOpen.value) closeFaq(); else openFaq(''); }
function openSuggestedFaq() { openFaq(draft.value.trim()); }
function chooseFaq(record) {
  if (!applyFaqDraft(record)) return;
  closeFaq();
  nextTick(() => draftInput.value?.focus({ preventScroll: true }));
}
function sendFaqEntry(record) {
  const revision = faqRevision;
  return sendFaq(record, () => revision === faqRevision && faqOpen.value);
}
function toggleTemplates() {
  emojiOpen.value = false;
  if (templatesOpen.value) closeTemplates();
  else {
    closeFaq();
    openTemplates();
  }
}
watch(faqKey, () => {
  faqOpen.value = false;
  suppressedFaqDraft = undefined;
  suggestions.dismiss();
}, { flush: 'sync' });
watch(canFaq, value => { if (!value) closeFaq(); }, { flush: 'sync' });
watch([draft, faqKey, canFaq, sendBusy, faqOpen, templatesOpen, () => faqPreferences.enabled], () => {
  if (draft.value !== suppressedFaqDraft) suppressedFaqDraft = undefined;
  suggestions.update();
});
onBeforeUnmount(suggestions.dispose);
const rows = computed(() => [...transcript.value.items]
  .filter(row => !isSuggestion(row) || assistant.visibleSuggestion(row))
  .sort((a, b) => Number(a.create_time || 0) - Number(b.create_time || 0)));
const quoteScope = computed(() => replyScope(props.user.defaultTenantId, props.user.id, selected.value || {}));
let shortcutScopeRevision = 0;
watch([quoteScope, () => props.visible, () => props.connected, selectedActive, pane, sendChannel],
  () => { shortcutScopeRevision++; }, { flush: 'sync' });
const quotes = computed(() => {
  const conversation = { ...selected.value, tenant_id: props.user.defaultTenantId };
  const result = new Map();
  for (const row of rows.value) {
    if (row.method && row.method !== 'send') continue;
    const quote = quotedMessage(row, transcript.value.items, conversation);
    if (quote) result.set(row, quote);
  }
  return result;
});
const filterOpen = ref(false);
const defaults = () => ({ dateRange: [], customer_name: '', whats_app_phone: '', marked: undefined });
const filter = reactive(defaults());
function datePresets() {
  const today = dayjs();
  const yesterday = today.subtract(1, 'day');
  return [
    { label: t('workbench.filterDates.today'), value: [today, today] },
    { label: t('workbench.filterDates.yesterday'), value: [yesterday, yesterday] },
    { label: t('workbench.filterDates.lastSevenDays'), value: [today.subtract(6, 'day'), today] },
  ];
}
const datesInvalid = computed(() => !!filter.dateRange?.length && !activeModule.isValidDateRange(filter.dateRange));
const popupContainer = node => node.closest('.workbench') || node.parentElement;
let loadingOlder = false;

async function commitPane() {
  if (details.value) return (await details.value.commit()) !== false;
  if (customer.value) return (await customer.value.commit()) !== false;
  return true;
}
async function confirmWorkbenchLeave() {
  if (!await confirmVoiceLeave() || !await commitPane()) return false;
  showPane('messages');
  return true;
}
async function leave(then) {
  if (await confirmWorkbenchLeave()) then();
}
function goBack() {
  if (awaitingVoiceConversation.value) return emit('leave-pending-call');
  return leave(back);
}
let changingPane = false;
async function switchPane(value) {
  if (pane.value === value || changingPane) return;
  const originalPane = pane.value, originalScope = quoteScope.value;
  changingPane = true;
  try {
    if (await commitPane() && props.visible && pane.value === originalPane && quoteScope.value === originalScope) showPane(value);
  } finally {
    changingPane = false;
  }
}
function runAction(action) {
  if (pane.value !== 'actions') return;
  showPane('messages');
  action();
}
function openFilter() {
  const saved = filters.value[tab.value];
  Object.assign(filter, defaults(), saved, { dateRange: [...(saved.dateRange || [])] });
  filterOpen.value = true;
}
function resetFilter() { Object.assign(filter, defaults()); }
function apply() {
  if (datesInvalid.value) return;
  applyFilter(filter);
  filterOpen.value = false;
}

async function sendOriginalAndNext() {
  if (!props.visible || pane.value !== 'messages' || !canSend.value || sendBusy.value ||
    switchingConversation || sendChannel.value === 'email') return;
  const revision = shortcutScopeRevision;
  const isCurrent = () => revision === shortcutScopeRevision;
  if (!draft.value.trim() && !attachments.value.length) return navigateConversation(1, isCurrent);
  if (await sendText({ original: true, isCurrent })) await navigateConversation(1, isCurrent);
}

async function navigateConversation(direction, isCurrent = () => true) {
  if (!isCurrent() || switchingConversation || !props.visible || !selectedActive.value || sendBusy.value) return;
  const source = selected.value.conversation_id;
  if (!adjacentConversation(activeItems.value, source, direction)) return;
  switchingConversation = true;
  try {
    await leave(() => {
      if (!isCurrent() || !props.visible || selected.value?.conversation_id !== source || pane.value !== 'messages' || sendBusy.value) return;
      const next = adjacentConversation(activeItems.value, source, direction);
      if (!next) return;
      openConversation(next);
      nextTick(() => {
        if (props.visible && selected.value?.conversation_id === next.conversation_id) {
          draftInput.value?.focus({ preventScroll: true });
        }
      });
    });
  } finally {
    switchingConversation = false;
  }
}
function fileSelected(event) {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file || !canUploadAttachment.value || sendBusy.value) return;
  closeFaq();
  closeTemplates();
  dismissFaqSuggestions();
  void uploadAttachment(file);
}
function removeFile(index) { attachments.value = attachments.value.filter((_, i) => i !== index); }

async function loadOlder() {
  loadingOlder = true;
  const previousHeight = scroll.value?.scrollHeight || 0;
  const previousTop = scroll.value?.scrollTop || 0;
  try {
    await loadTranscript();
    await nextTick();
    if (scroll.value) scroll.value.scrollTop = scroll.value.scrollHeight - previousHeight + previousTop;
  } finally { loadingOlder = false; }
}
watch(rows, async () => {
  if (loadingOlder) return;
  const follow = !scroll.value || scroll.value.scrollHeight - scroll.value.scrollTop - scroll.value.clientHeight < 96;
  await nextTick();
  if (scroll.value && follow) scroll.value.scrollTop = scroll.value.scrollHeight;
});
function delivery(status) {
  const key = 'workbench.messageDelivery.' + status;
  return t(te(key) ? key : 'workbench.messageDelivery.sent');
}
function viberKind(row) { return getViberMessageType(row, selected.value || {}); }
function isTemplate(row) {
  return row.message_type === 'template' || getTemplateComponents(row).length > 0 || toCarouselDisplayCards(row).length > 0;
}
function attachment(row) {
  if (!['image', 'sticker', 'audio', 'voice', 'video', 'file', 'document'].includes(row.message_type)) return null;
  if (viberKind(row) === 'image') return null;
  const conversation = selected.value;
  const channel = isViberMessage(row, conversation) ? 'viber' : getChannel(row) || getChannel(conversation);
  return {
    type: row.message_type, url: omniMessageUrl(row), mediaId: row.message?.media_id || row.media_id,
    channel: channel === '2' ? 'whatsapp' : channel,
    userId: row.user_id ?? row.from_id, incoming: !isSelfMessage(row), filename: omniMessageFilename(row),
    waPhone: channel === 'zoa' ? 'zalo_oa' : conversation.user_channel_id || conversation.service_account || '',
    mimeType: row.message?.mime_type || row.mime_type, preloadAudio: row.__preloadAudio === true, scope: quoteScope.value,
  };
}
</script>

<style scoped>
.digital-workbench {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #fff;
}

.digital-workbench.conversation-open {
  position: relative;
  background: #f6f6f6;
}

.workbench-tabs,
.chat-heading {
  display: flex;
  flex: none;
  align-items: center;
  padding: 6px 10px;
  gap: 5px;
  background: white;
}

.workbench-tabs {
  margin: 0 14px;
  padding: 0;
  gap: 16px;
  border-bottom: 1px solid #edf3ef;
}

.workbench-tabs :deep(button.ant-btn) {
  min-height: 40px;
  padding: 0;
  border-radius: 0;
  color: #71867c;
  font-size: 13px;
}

.workbench-tabs :deep(button.chosen) {
  box-shadow: inset 0 -2px #10b879;
  color: #079e66;
  font-weight: 700;
}

.workbench-tabs :deep(button.list-tab:is(:hover, :active)) {
  color: var(--omni-accent);
  background: transparent;
}

.tab-actions {
  display: flex;
  flex: none;
  margin-left: auto;
}

.tab-actions :deep(button.tool) {
  display: grid;
  place-items: center;
  flex: none;
  width: 32px;
}

.tab-actions :deep(.anticon) {
  font-size: 16px;
  color: #587669;
}

.digital-workbench :deep(.filter-drawer .ant-drawer-content-wrapper) {
  max-width: 360px;
}

.digital-workbench :deep(.filter-drawer .ant-drawer-content) {
  border-radius: 10px 0 0 10px;
  overflow: hidden;
}

.digital-workbench :deep(.filter-drawer .ant-drawer-mask) {
  background: rgb(0 0 0 / 38%);
}

.filter-sheet {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: auto;
  padding: 18px 16px 16px;
  color: #18372e;
  background: #fff;
}

.filter-sheet header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 14px;
}

.filter-sheet label {
  display: grid;
  gap: 5px;
  min-width: 0;
  margin-bottom: 10px;
  color: #536d60;
  font-size: 12px;
}

.filter-sheet :deep(.ant-input),
.filter-sheet :deep(.ant-picker),
.filter-sheet :deep(.ant-select-selector) {
  width: 100%;
  min-width: 0;
  min-height: 38px;
  border-color: #dce8e2;
  border-radius: 9px;
}

.filter-sheet :deep(.ant-input),
.filter-sheet :deep(.ant-picker-input > input) {
  font-size: 12px;
}

.filter-sheet :deep(.ant-picker-range-separator) {
  padding: 0 3px;
}

.filter-sheet :deep(.ant-select-selection-placeholder),
.filter-sheet :deep(.ant-select-selection-item) {
  line-height: 36px;
  font-size: 12px;
}

.filter-sheet :deep(.filter-close) {
  display: grid;
  place-items: center;
  flex: none;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  color: #5c7169;
  background: #f0f5f2;
}

.filter-sheet footer {
  display: flex;
  gap: 8px;
  margin-top: auto;
  padding-top: 14px;
}

.filter-sheet footer :deep(button) {
  flex: 1;
  min-height: 42px;
  border: 0;
  border-radius: 10px;
  color: #316453;
  background: #eaf7f0;
}

.filter-sheet footer :deep(.apply-filter) {
  color: #fff;
  background: #10b879;
}

.filter-sheet footer :deep(.apply-filter:hover:not(:disabled)) {
  color: #fff;
  background: #10a970;
}

.filter-sheet footer :deep(button:disabled) {
  opacity: .5;
}

.conversation-list-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.conversation-list-scroll.active-list {
  overflow-anchor: none;
}

.conversation-list-scroll {
  padding: 0 14px;
  background: #fff;
}

.chosen {
  color: #007f5c;
  font-weight: 600;
}

.chat-heading {
  gap: 10px;
  min-height: 56px;
  border-bottom: 1px solid #e6f0ea;
}

.chat-customer {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
}

.chat-customer-name {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 5px;
}

.chat-customer-name img {
  flex: none;
  width: 18px;
  height: 18px;
  object-fit: contain;
}

.chat-customer strong,
.chat-customer span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-customer span {
  color: #668076;
  font-size: 11px;
}

.chat-content {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.drawer-customer.customer-profile {
  padding-inline: 0;
}

.drawer-customer :deep(.field) {
  grid-template-columns: minmax(0, 84px) minmax(0, 1fr);
  gap: 8px;
  align-items: baseline;
}

.translate-send {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #668076;
  font-size: 11px;
  line-height: 1.4;
  cursor: pointer;
}

.translate-send :deep(.ant-switch) {
  flex: none;
  width: 28px;
  min-width: 28px;
  height: 16px;
  line-height: 16px;
  background: #bdccc2;
}

.translate-send :deep(.ant-switch-checked) {
  background: var(--omni-accent, #00a062);
}

.translate-send :deep(.ant-switch:focus-visible) {
  box-shadow: 0 0 0 2px #a4ddc4;
}

.assistant-toolbar {
  flex: none;
  background: #f0faf5;
  color: #31594a;
  font-size: 12px;
}

.assistant-toolbar-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px 2px 12px;
}

.assistant-toolbar-actions strong {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.assistant-action.ant-btn {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 36px;
  height: 36px;
  padding: 0;
  border-radius: 8px;
  color: #087e54;
  font-size: 16px;
}

.assistant-action.ant-btn:disabled {
  color: #6f8b7e;
  opacity: .5;
}

.assistant-action.ant-btn:hover:not(:disabled),
.assistant-action.ant-btn:focus-visible:not(:disabled) {
  color: #087e54;
  background: #e0f2e8;
}

.assistant-generate-icon {
  display: block;
  width: 16px;
  height: 16px;
}

.assistant-issue,
.assistant-wait {
  margin: 0;
  padding: 0 12px 6px;
}

.assistant-issue {
  color: #a23324;
}

.assistant-prompt-form {
  display: grid;
  gap: 8px;
}

.assistant-prompt-form label {
  display: grid;
  gap: 6px;
}

.assistant-prompt-form footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.composer-emoji-panel {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(30px, 1fr));
  max-height: 120px;
  overflow: auto;
  border: 1px solid #e2ebe6;
  border-radius: 8px;
  padding: 4px;
  background: white;
}

.composer-emoji-panel button {
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: none;
  cursor: pointer;
}

.composer-emoji-panel button:hover {
  background: #edf7f2;
}

.voice-acw-note {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 12px;
  color: var(--omni-muted);
  background: #f0f7f4;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.transcript-region {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.transcript {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 10px 12px;
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
}

.older {
  display: block;
  margin: 0 auto 8px;
}

.transcript-error {
  display: grid;
  justify-items: center;
  gap: 4px;
  padding: 6px 0 8px;
  text-align: center;
  color: #668076;
  font-size: 12px;
}

.transcript-retry.ant-btn {
  color: #008957;
}

.transcript-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
}

.transcript-row.event {
  align-items: center;
}

time,
.delivery,
.event-copy,
.empty,
.read-only {
  color: #536b62;
  font-size: 11px;
}

.transcript-row time {
  align-self: center;
  color: #84998e;
}

.event-copy {
  margin: 0;
  padding: 4px 12px;
  border-radius: 14px 14px 0 14px;
  background: #eee;
  color: #69766f;
  text-align: center;
  overflow-wrap: anywhere;
}

.message-line {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.outbound .message-line {
  flex-direction: row-reverse;
}

.message-avatar {
  display: grid;
  place-items: center;
  flex: 0 0 32px;
  height: 32px;
  border-radius: 50%;
  background: #3d95e5;
  color: #fff;
  font-size: 13px;
  line-height: 1;
}

.outbound .message-avatar {
  background: #28bd76;
}

.message-content {
  position: relative;
  min-width: 0;
  max-width: calc(100% - 40px);
  overflow-wrap: anywhere;
}

.transcript-row:not(.outbound) .message-content> :deep(.message-translation) {
  right: auto;
  left: 0;
  justify-content: flex-start;
}

@media (hover: hover) and (pointer: fine) {

  .message-content:hover> :deep(.message-translation:not(.is-active)),
  .message-content:focus-within> :deep(.message-translation:not(.is-active)) {
    opacity: 1;
    pointer-events: auto;
  }
}

.call-permission-reply {
  margin: 3px 0 0;
  padding: 3px 8px;
  border-radius: 8px;
  background: #e7f5ee;
  color: #08754c;
  font-size: 11px;
}

.call-permission-reply.reject {
  background: #fbefef;
  color: #9c3c3c;
}

.empty,
.read-only {
  text-align: center;
  padding: 8px;
}

.read-only {
  flex: none;
  margin: 0;
  padding: 13px 8px;
  background: #fff;
}

.bubble {
  min-width: 0;
  max-width: 100%;
  padding: 8px 12px;
  border-radius: 10px 10px 10px 0;
  background: #d5e4fa;
  color: #23453a;
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
  word-break: break-word;
  white-space: pre-wrap;
}

.outbound .bubble {
  background: #fff;
  border-radius: 10px 10px 0 10px;
}

.bubble.survey-bubble {
  background: #fff;
}

.call-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.call-summary strong {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.message-quote {
  margin-bottom: 6px;
}

.delivery {
  display: block;
  text-align: right;
  margin-top: 5px;
}

.delivery:first-letter {
  text-transform: uppercase;
}

.delivery-failed {
  color: #b54343;
}

.delivery-error-icon {
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  min-height: 20px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  cursor: help;
  vertical-align: middle;
}

.compose {
  flex: none;
  display: grid;
  gap: 6px;
  padding: 6px 12px max(12px, env(safe-area-inset-bottom));
  border-top: 1px solid #e2ebe6;
  background: white;
}

.composer-glyph {
  display: block;
  width: 15px;
  height: 15px;
  background: currentColor;
  mask-position: center;
  mask-size: contain;
  mask-repeat: no-repeat;
}

.glyph-emoji {
  mask-image: url('../assets/composer-emoji.svg');
}

.glyph-folder {
  mask-image: url('../assets/composer-folder.svg');
}

.glyph-template {
  mask-image: url('../assets/composer-template.svg');
}

.format-action.composer-action.ant-btn {
  color: #00a062;
}

.format-action.composer-action.ant-btn:hover:not(:disabled),
.format-action.composer-action.ant-btn:focus-visible:not(:disabled) {
  --format-glyph-background: #f0f8f4;
  color: #00804e;
  background: #f0f8f4;
}

.format-action.composer-action.ant-btn:disabled {
  color: #b8c0bc;
}

.format-glyph {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.65;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.format-glyph-mask {
  fill: var(--format-glyph-background, #fff);
  stroke: var(--format-glyph-background, #fff);
  stroke-width: 4.2;
}

.compose-input {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.compose-input :deep(textarea) {
  flex: 1;
  min-width: 0;
  min-height: 36px;
  border-radius: 10px;
  resize: none;
  border-color: #dce8e2;
  color: #27463b;
  font-size: 12px;
}

.compose-send.ant-btn {
  flex: none;
  min-height: 36px;
  padding-inline: 7px;
  border-radius: 10px;
  color: #fff;
  background: #10b879;
  font-size: 12px;
}

.compose-send.ant-btn:hover:not(:disabled),
.compose-send.ant-btn:active:not(:disabled) {
  color: #fff;
  background: #0a9b63;
}

.compose-send.ant-btn:disabled {
  color: #fff;
  background: #10b879;
  opacity: .45;
}

.compose p {
  color: #a02a19;
  margin: 0;
}

.attachment-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.attachment-list img {
  width: 24px;
  height: 24px;
  object-fit: cover;
  border-radius: 4px;
  vertical-align: middle;
}
</style>
