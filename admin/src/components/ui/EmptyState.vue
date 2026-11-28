<script setup>
// <EmptyState icon="search" title="Ничего не найдено" text="..."> <Button label="Сбросить" /> </EmptyState>
import Icon from './Icon.vue'
defineProps({ icon: { type: String, default: 'search' }, title: { type: String, default: '' }, text: { type: String, default: '' } })
</script>

<template>
  <div class="empty">
    <div class="ill"><Icon :name="icon" size="s20" /></div>
    <h3 v-if="title">{{ title }}</h3>
    <p v-if="text">{{ text }}</p>
    <slot />
  </div>
</template>

<style>
/* a phone: no empty decorative space (rule 5.1); base.css keeps the desktop padding until stage 9 moves the rule here */
@media (max-width: 767px) { .empty { padding: 24px 12px; } }
</style>
