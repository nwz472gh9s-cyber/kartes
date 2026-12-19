# Κάρτες επανάληψης

Εφαρμογή καρτών επανάληψης σε διαστήματα (τύπου Anki) για κινητό, ως σελίδα που μπαίνει στην οθόνη Αφετηρίας. Δουλεύει χωρίς σήμα, χωρίς λογαριασμό.

**Οι κάρτες αποθηκεύονται μόνο στη συσκευή (IndexedDB).** Αυτό το repository περιέχει μόνο κώδικα. Αντίγραφο ασφαλείας γίνεται σε αρχείο `.json` που κρατάς εσύ. Η σελίδα έχει Content-Security-Policy χωρίς εξωτερικές συνδέσεις. Μην αποθηκεύεις στοιχεία ασθενών.

- Πρόγραμμα επαναλήψεων: FSRS-6 μέσω [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs).
- Εισαγωγή: `.apkg`/`.colpkg` του Anki (παλιά μορφή `collection.anki2/anki21` και νέα `anki21b`), με εικόνες, cloze και Image Occlusion. Επίσης `.txt`/`.csv` (ερώτηση, απάντηση ανά γραμμή).
- Η πρόοδος του Anki δεν μεταφέρεται: οι κάρτες μπαίνουν ως νέες.

Εργαλείο μελέτης για προσωπική χρήση, όχι πιστοποιημένο λογισμικό.

## Βιβλιοθήκες (τοπικά στο `lib/`)

- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) 6.0.1, MIT (πακεταρισμένο σε IIFE με esbuild)
- [sql.js](https://github.com/sql-js/sql.js) 1.17.0, MIT
- [fflate](https://github.com/101arrowz/fflate) 0.8.4, MIT
- [fzstd](https://github.com/101arrowz/fzstd) 0.1.1, MIT

Anki is a trademark of Ankitects Pty Ltd. Η εφαρμογή αυτή δεν σχετίζεται με το Anki.
