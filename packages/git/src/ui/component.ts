export const gitComponent = {
  id: 'git',
  views: [],
  selectedConversationViews: [],
  utilityViews: [],
  keybindings: [
    { id: 'gitops.open' },
    { id: 'gitops.toggleChangedFiles', renderer: true, allowFromTextInput: () => false },
  ],
} as const
