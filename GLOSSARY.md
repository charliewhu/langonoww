# Langonoww

A reading companion where a Reader tracks which words they know while working through Texts.

## Language

**Reader**:
A person who adds Texts and tracks their vocabulary.

**Text**:
A piece of reading content made up of word occurrences and non-word content such as punctuation and whitespace.

**Word**:
A distinct lexical item encountered by a Reader. Repeated occurrences of a word refer to the same Word.
_Avoid_: Token, term

**Word occurrence**:
A single appearance of a Word in a Text.
_Avoid_: Token

**Word status**:
The Reader's relationship to a Word, one of Known, Unknown, or Difficult.

**Known**:
A Word status meaning the Reader knows the word.

**Unknown**:
A Word status meaning the Reader has not yet marked the Word as Known or Difficult.
_Avoid_: Using "unknown" for the Unfamiliar stat

**Difficult**:
A Word status meaning the Reader finds the word hard.

**Unfamiliar word**:
A word occurrence whose Word is not Known, meaning its status is Unknown or Difficult.
_Avoid_: Unknown word, unknown

**Unfamiliar count**:
The number of unfamiliar word occurrences in a Text.

**Unfamiliar percentage**:
The unfamiliar count divided by all word occurrences in the Text, rounded to the nearest whole percent; zero when the Text has no word occurrences.

**Complete a Text**:
Mark every Unknown Word in a Text as Known, leaving Difficult Words unchanged.
