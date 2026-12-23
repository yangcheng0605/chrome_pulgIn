import { createApp } from 'vue'
import App from './App.vue'
import router from "../router"
const app = createApp(App)
import { Spin, Image, message, Steps, Drawer, Collapse, Dropdown, Modal, ConfigProvider, Menu, Layout, Input, Button, Form, Checkbox, Radio, TimePicker, Select, Row, Tooltip, 
  Col, Tabs, DatePicker, Space, InputNumber, Slider, Badge, Divider, Empty, 
  Switch,  Pagination, Alert } from 'ant-design-vue';
  // 常用的ant-design-vue组件
app.use(Image)
app.use(Spin)
app.use(Steps)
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
app.use(Row)
app.use(Col)
app.use(Tabs)
app.use(DatePicker)
app.use(TimePicker)
app.use(Tooltip)
app.use(Space)
app.use(Slider)
app.use(Badge)
app.use(Divider)
app.use(Empty)
app.use(Switch)
app.use(Pagination)
app.use(Alert)

app.use(router).mount('#app')