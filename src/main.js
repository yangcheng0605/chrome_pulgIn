import { createApp } from 'vue'
import App from './App.vue'
import router from "./router"
const app = createApp(App)
import { Spin, Image, message, Drawer, Collapse, Dropdown, Modal, ConfigProvider, Menu, Layout, Input, Button, Form, Checkbox, Radio, TimePicker, Select, Card, Row, Tooltip, 
  Col, DatePicker, Space, InputNumber, Slider, Badge, Tag, Avatar, Statistic, Divider, Empty, 
  Switch, Pagination, Alert } from 'ant-design-vue';
  // 常用的ant-design-vue组件
message.config({
  maxCount: 1, // message最大显示数, 超过限制时，最早的消息会被自动关闭
});
app.use(Image)
app.use(Spin)
app.use(Modal)
app.use(Button)
app.use(Collapse)
app.use(Dropdown)
app.use(Drawer)
app.use(ConfigProvider)
app.use(Input)
app.use(Form)
app.use(Layout)
app.use(Menu)
app.use(InputNumber)
app.use(Checkbox)
app.use(Radio)
app.use(Select)
app.use(Card)
app.use(Row)
app.use(Col)
app.use(DatePicker)
app.use(TimePicker)
app.use(Tooltip)
app.use(Space)
app.use(Slider)
app.use(Badge)
app.use(Tag)
app.use(Avatar)
app.use(Statistic)
app.use(Divider)
app.use(Empty)
app.use(Switch)
app.use(Pagination)
app.use(Alert)

app.use(router).mount('#app')