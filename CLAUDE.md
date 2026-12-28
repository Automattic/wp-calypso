@AGENTS.md

- Preserve curly quotes and apostrophes (“” ‘’) exactly as in the source; don't replace them with straight quotes or `\u` escapes. When using the Edit tool on a string that contains them, leave the string's delimiters out of `old_string` and `new_string`: if you type a straight quote by mistake, the tool can turn the delimiters curly and break the code.
