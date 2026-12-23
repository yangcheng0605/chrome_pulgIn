<template>
  <main class="wrapper">
    <router-view />
    </main>
</template>

<script>
import "@/assets/styles.less";
export default {
  name: 'App',
  components: {
  }
}
</script>

<style>
body{
  margin: 0;
}
#app {
  font-family: Avenir, Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-align: center;
  color: #2c3e50;
}
</style>
