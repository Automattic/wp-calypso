# Card Component

The Dashboard card, built on `Card` from `@wordpress/ui`.

## Parts

- `Card` renders `Card.Root`. `size` (`xSmall`, `small`, `medium`, `large`) sets the padding of every section through `--wp-ui-card-padding`, and `isBorderless` removes the border. Cards use the `small` padding on narrow viewports, except `xSmall`.
- `CardBody` renders `Card.Content` and `CardHeader` renders `Card.Header`.
- `CardFooter`, `CardDivider` and `CardMedia` have no equivalent in `@wordpress/ui`. They are Dashboard parts kept for the screens that already use them: prefer a layout without them in new code.

`CardBody`, `CardHeader` and `CardFooter` take a `size` of their own, either one value or one value per side, for a section whose padding differs from the rest of the card.

## Styling

Each part carries a class to target from a caller's stylesheet: `dashboard-card`, `dashboard-card__body`, `dashboard-card__header`, `dashboard-card__footer`, `dashboard-card__divider` and `dashboard-card__media`.

The border of the card is a real `border`, not a `box-shadow`, and the card clips what overflows it.
