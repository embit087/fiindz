# `open 1,2,3,4` right after `fiindz --ls` opens those rows as browser tabs (fiindz --open).
# Only when every argument is a list selection (1,3  '#1,#3'  2-4  :3000) and no file of
# that name exists here; everything else (files, folders, apps, URLs, -a/-R flags)
# goes to macOS /usr/bin/open unchanged. Delete this file to undo.
function open --description 'fiindz list rows as browser tabs; otherwise macOS open'
    if test (count $argv) -gt 0
        set -l picks 1
        for a in $argv
            if not string match -qr '^[#:0-9][#:0-9,-]*$' -- $a; or test -e "$a"
                set picks 0
                break
            end
        end
        if test $picks -eq 1
            fiindz --open $argv
            return
        end
    end
    command open $argv
end
