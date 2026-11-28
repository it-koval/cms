<script setup>
import { groups } from './groups.js'
</script>

<template>
  <section>
    <h1>Prototypes (dev only)</h1>
    <ul>
      <li v-for="(group, key) in groups" :key="key">
        <router-link :to="`/__proto/${key}`">{{ group.title }}</router-link>
      </li>
    </ul>
  </section>
</template>
