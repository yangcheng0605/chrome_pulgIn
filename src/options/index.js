import { createApp } from "vue";
import App from "./App.vue";

const app = createApp(App);
import {
  Modal,
  Menu,
  Input,
  Button,
  Form,
  Checkbox,
  Radio,
  Select,
  Card,
  Row,
  Tooltip,
  Col,
  Space,
  InputNumber,
  Divider,
  Empty,
  Switch,
  Pagination,
  List,
  Alert
} from "ant-design-vue";
// 常用的ant-design-vue组件
app.use(Modal);
app.use(Button);
app.use(Input);
app.use(Form);
app.use(Menu);
app.use(InputNumber);
app.use(Checkbox);
app.use(Radio);
app.use(Select);
app.use(Card);
app.use(Row);
app.use(Col);
app.use(Tooltip);
app.use(Space);
app.use(Divider);
app.use(Empty);
app.use(Switch);
app.use(Pagination);
app.use(List);
app.use(Alert)

app.mount("#app");
