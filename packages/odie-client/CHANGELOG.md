# Changelog

## Unreleased

- Show a question the bot drafted for the public forums (`context.forum_topic_form`) as a form to review, edit and post from the chat. `?help-center=forum-draft` shows it with mocked data.
- Breaking: Require `@wordpress/api-fetch` 8.4.1, `@wordpress/components` ^45.2.1, `@wordpress/data` ^11.4.1, `@wordpress/element` ^10.4.1, `@wordpress/html-entities` ^5.4.1, `@wordpress/i18n` ^7.4.1, `@wordpress/react-i18n` ^5.4.1 and `@wordpress/url` ^5.4.1.
- Draw the attachment preview's remove control as a round badge around `closeSmall`, since `@wordpress/icons` 21 removes `cancelCircleFilled`.
- Require `@wordpress/icons` ^21.2.1, whose icons are drawn with strokes that take their color from `color` rather than `fill`.
- Remove the unused `autosize` and `@types/autosize` dependencies.
- Depend on `motion`, `framer-motion`'s new name, and import it from `motion/react`.
- Choose the failed-upload notice by whether one file or several failed, so languages with several plural forms no longer show the singular for counts like 21.

## 1.0.1

- Declare React 19 compatibility for package consumers (#111721).
