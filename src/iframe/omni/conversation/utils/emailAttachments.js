/** 模块：管理邮件附件上传、移除、失败保留及关闭时的资源清理。 */
/** Own uploads until an email record references them. Never reuse them in another identity. */
export function createEmailAttachments({ api, getOwner, onChange = () => {} }) {
  const owner = getOwner();
  let active = true,
    committed = false,
    committing = false,
    possiblyReferenced = false,
    pending = 0,
    counter = 0;
  let files = [],
    issue = '';
  const sameOwner = () => owner === getOwner();
  const current = () => active && sameOwner();
  const publish = () =>
    current() &&
    onChange({
      files: [...files],
      busy: pending > 0,
      locked: committed || committing || possiblyReferenced,
      issue,
    });
  async function cleanup(keys) {
    if (!keys.length || !sameOwner()) return;
    try {
      await api.deleteEmailAttachments(keys);
    } catch (_) {
      /* Best effort after closing. */
    }
  }
  async function upload(file) {
    if (!current() || committed || committing || possiblyReferenced) return false;
    pending++;
    issue = '';
    publish();
    try {
      const response = await api.uploadEmailAttachment(file);
      const key = response?.data?.data?.id;
      if (response?.data?.code !== 0 || typeof key !== 'string' || !key.trim())
        throw Error('Invalid attachment');
      if (!current()) {
        await cleanup([key]);
        return false;
      }
      files = [...files, { uid: String(++counter), name: file.name, storageKey: key }];
    } catch (_) {
      if (current()) issue = 'attachmentUploadFailed';
    } finally {
      pending--;
      publish();
    }
    return false;
  }
  async function remove(file) {
    if (
      !current() ||
      committed ||
      committing ||
      possiblyReferenced ||
      pending ||
      !files.some((item) => item.uid === file.uid)
    )
      return false;
    pending++;
    issue = '';
    publish();
    try {
      const response = await api.deleteEmailAttachments([file.storageKey]);
      if (!current()) return false;
      if (response?.data?.code !== 0) throw Error('Delete failed');
      files = files.filter((item) => item.uid !== file.uid);
      return true;
    } catch (_) {
      if (current()) issue = 'attachmentDeleteFailed';
      return false;
    } finally {
      pending--;
      publish();
    }
  }
  return {
    upload,
    remove,
    beginCommit() {
      committing = true;
      publish();
    },
    finishCommit(accepted) {
      // A lost response may still have created a record. Keep its referenced objects.
      if (accepted == null) {
        possiblyReferenced = true;
        committing = false;
        publish();
        return;
      }
      committing = false;
      committed = accepted;
      if (!active) {
        if (!committed && !possiblyReferenced) void cleanup(files.map((file) => file.storageKey));
        files = [];
      } else publish();
    },
    dispose() {
      if (!active) return;
      active = false;
      if (!committed && !committing && !possiblyReferenced)
        void cleanup(files.map((file) => file.storageKey));
      if (!committing) files = [];
    },
  };
}
