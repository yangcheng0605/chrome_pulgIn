/** 公共映射：会话渠道对应的图标和展示名称，供列表、标题与详情复用。 */
import voiceIcon from '../../shared/views/omni/chat/img/phone.svg';
import whatsappIcon from '../../shared/assets/img/chat_wa.svg';
import webchatIcon from '../../shared/assets/img/webchat.svg';
import emailIcon from '../../shared/assets/img/chat_email.svg';
import viberIcon from '../../shared/assets/img/message_qr.svg';
import instagramIcon from '../../shared/assets/img/ins.svg';
import messengerIcon from '../../shared/assets/img/messenger.svg';
import lineIcon from '../../shared/assets/img/line.svg';
import zaloIcon from '../../shared/assets/img/zalo.svg';

const channelIcons = {
  voice: voiceIcon,
  telephony: voiceIcon,
  whatsapp: whatsappIcon,
  webchat: webchatIcon,
  email: emailIcon,
  viber: viberIcon,
  instagram: instagramIcon,
  messenger: messengerIcon,
  line: lineIcon,
  zoa: zaloIcon,
  zalo: zaloIcon,
};

export default channelIcons;

const channelNames = {
  whatsapp: 'WhatsApp',
  webchat: 'Webchat',
  viber: 'Viber',
  instagram: 'Instagram',
  messenger: 'Messenger',
  line: 'LINE',
  zoa: 'Zalo',
  zalo: 'Zalo',
  telephony: 'Telephony',
  voice: 'Voice'
};

export function getChannelName(channel, t) {
  if (channel === 'voice' || channel === 'telephony') return t('workbench.voice');
  if (channel === 'email') return t('workbench.email');
  return channelNames[channel] || channel;
}
