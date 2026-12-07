// Novisteps Unsolved Problem Picker (Prrapp, MIT) - bookmarklet loader version
(() => {
    'use strict';

    const GRADES = [
        '11Q', '10Q', '9Q', '8Q', '7Q', '6Q', '5Q',
        '4Q', '3Q', '2Q', '1Q',
        '1D', '2D', '3D', '4D', '5D', '6D'
    ];

    const CONTEST_TYPES = [
        { value: '', label: '限定しない' },
        { value: 'abc', label: 'ABC' },
        { value: 'arc', label: 'ARC' },
        { value: 'agc', label: 'AGC' },
        { value: 'awc', label: 'AWC' },
    ];

    /**
     * 回答状況を取得する。
     * Novistepsの現在のDOM、およびClimbModeの実装に合わせている。
     */
    function getProblemStatus(row) {
        if (!row) return 'Unknown';

        const img = row.querySelector(
            'img[alt="AC"], ' +
            'img[alt="解説AC"], ' +
            'img[alt="挑戦中"], ' +
            'img[alt="未挑戦"]'
        );

        if (img) {
            return img.getAttribute('alt').trim();
        }

        // フォールバック
        const firstTd = row.querySelector('td');

        if (firstTd) {
            const button = firstTd.querySelector('button');

            if (button) {
                return button.textContent.trim();
            }

            const text = firstTd.textContent.trim();

            if (
                text === 'AC' ||
                text === '解説AC' ||
                text === '挑戦中' ||
                text === '未挑戦'
            ) {
                return text;
            }
        }

        return 'Unknown';
    }

    /**
     * 未ACか判定。
     *
     * AC・解説ACは消化済みとして除外する。
     */
    function isUnsolved(row) {
        const status = getProblemStatus(row);

        return status !== 'AC' && status !== '解説AC';
    }

    /**
     * 指定グレードのボタンを探す。
     */
    function findGradeButton(grade) {
        const buttons = [...document.querySelectorAll('button')];

        return buttons.find(button => {
            const text = button.textContent.trim();

            return new RegExp(
                '^' + escapeRegExp(grade) + '(?:\\W|$)'
            ).test(text);
        }) ?? null;
    }

    /**
     * 正規表現用エスケープ。
     */
    function escapeRegExp(text) {
        return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    /**
     * グレードボタンの周辺から問題リンクを持つコンテナを探す。
     *
     * ClimbModeのcontent.jsと同じく、最大5階層たどる。
     */
    function findProblemContainer(gradeButton) {
        let container = gradeButton;
        let links = [];

        for (let depth = 0; depth < 5; depth++) {
            container = container.parentElement;

            if (!container || container === document.body) {
                break;
            }

            links = [...container.querySelectorAll(
                'a[href*="atcoder.jp/contests/"]'
            )];

            if (links.length > 0) {
                return container;
            }
        }

        return null;
    }

    /**
     * グレードを展開する。
     */
    async function expandGrade(gradeButton) {
        const expanded = gradeButton.getAttribute('aria-expanded');

        if (expanded !== 'true') {
            gradeButton.click();

            // SvelteのDOM更新を少し待つ
            await wait(300);
        }
    }

    /** コンテストが指定された種別・回数の範囲内か判定する。
     *
     * contestFilter:
     *   type: 'abc' | 'arc' | 'agc' | 'awc' | ''
     *   start: number
     *   end: number
     *
     * 回数は [start, end) の半開区間。
     */
    let contestFilter = {
        type: '',
        start: 0,
        end: Infinity
    };

    function isContestInRange(link) {
         const match = link.href.match(
             /atcoder\.jp\/contests\/(abc|arc|agc|awc)(\d+)/
         );

        // ABC/ARC/AGC/AWC以外は、種別を限定しない場合のみ対象
         if (!match) {
            return contestFilter.type === '';
         }

        const [, type, numberText] = match;
        const number = Number(numberText);

        if (
            contestFilter.type !== '' &&
            type !== contestFilter.type
        ) {
            return false;
        }

        return (
            contestFilter.start <= number &&
            number < contestFilter.end
        );
    }


    /**
     * 指定グレードの未AC問題を取得する。
     */
    function getUnsolvedProblems(container) {
        const links = [...container.querySelectorAll(
            'a[href*="atcoder.jp/contests/"]'
        )];

        const problems = [];

        for (const link of links) {
            const row = link.closest('tr');

            if (!row) {
                continue;
            }

            if (!isContestInRange(link)) {
                continue;
            }

            if (!isUnsolved(row)) {
                continue;
            }

            problems.push({
                link,
                row,
                title: link.textContent.trim(),
                url: link.href
            });
        }

        // 同じrowが複数リンクで拾われる場合に備える
        const unique = [];
        const seen = new Set();

        for (const problem of problems) {
            if (seen.has(problem.row)) {
                continue;
            }

            seen.add(problem.row);
            unique.push(problem);
        }

        return unique;
    }

    /**
     * ランダムに1問選ぶ。
     */
    function chooseRandom(array) {
        if (array.length === 0) {
            return null;
        }

        const index = Math.floor(Math.random() * array.length);

        return array[index];
    }

    /**
     * 選択した問題をグレード内の一番上へ移動。
     */
    function moveToTop(problem) {
        const row = problem.row;
        const tbody = row.parentElement;

        if (!tbody) {
            throw new Error('問題行の親要素が見つかりません。');
        }

        // ヘッダー行などがtbody内にある場合、
        // 「問題行の中で一番上」にする。
        const firstProblemRow = [...tbody.querySelectorAll('tr')]
            .find(tr => tr.querySelector(
                'a[href*="atcoder.jp/contests/"]'
            ));

        if (!firstProblemRow) {
            throw new Error('問題行が見つかりません。');
        }

        if (row !== firstProblemRow) {
            tbody.insertBefore(row, firstProblemRow);
        }

        // 選択した問題を目立たせる
        row.scrollIntoView({
            behavior: 'smooth',
            block: 'center'
        });

        row.style.setProperty(
            'background-color',
            'rgba(255, 215, 0, 0.25)',
            'important'
        );

        row.style.setProperty(
            'outline',
            '3px solid gold',
            'important'
        );

        row.style.setProperty(
            'outline-offset',
            '-2px'
        );
    }

    /**
     * メッセージ表示用。
     */
    function showMessage(message) {
        const dialog = document.createElement('dialog');

        dialog.innerHTML = `
            <form method="dialog">
                <p style="
                    margin: 0 0 16px;
                    font-size: 16px;
                    white-space: pre-wrap;
                ">${escapeHtml(message)}</p>

                <button style="
                    padding: 6px 18px;
                    cursor: pointer;
                ">OK</button>
            </form>
        `;

        document.body.appendChild(dialog);

        dialog.addEventListener('close', () => {
            dialog.remove();
        });

        dialog.showModal();
    }

    function addPickerButton() {
        const button = document.createElement('button');

        button.textContent = '未AC問題を取得';
        button.style.cssText = `
        position: fixed;
        right: 20px;
        bottom: 20px;
        z-index: 99999;
        padding: 12px 18px;
        border: none;
        border-radius: 8px;
        background: #2563eb;
        color: white;
        font-size: 17px;
        font-weight: bold;
        cursor: pointer;
        box-shadow: 0 3px 10px rgba(0,0,0,0.2);
        `;

        button.addEventListener('click', main);

        document.body.appendChild(button);
    }


    /**
     * グレード選択ダイアログ。
     */
    function showGradeDialog() {
        return new Promise(resolve => {
            const dialog = document.createElement('dialog');

            dialog.style.cssText = `
                     border: none;
                     border-radius: 10px;
                     padding: 24px;
                    min-width: 360px;
                     box-shadow: 0 8px 40px rgba(0,0,0,0.25);
                 `;

            const options = GRADES.map(
                grade => `
                         <option value="${grade}">
                             ${grade}
                         </option>
                     `
            ).join('');

            const contestTypeOptions = CONTEST_TYPES.map(
                ({ value, label }) => `
                        <option value="${value}">
                            ${label}
                        </option>
                    `
            ).join('');

            dialog.innerHTML = `
                     <form method="dialog">
                         <h2 style="
                             margin: 0 0 16px;
                             font-size: 20px;
                         ">
                            取得条件
                         </h2>

                        <label style="
                            display: block;
                            margin-bottom: 6px;
                            font-weight: bold;
                        ">
                            グレード
                        </label>

                         <select
                             id="novisteps-grade"
                             style="
                                 width: 100%;
                                 padding: 8px;
                                 margin-bottom: 16px;
                                 font-size: 16px;
                             "
                         >
                             ${options}
                         </select>

                        <label style="
                            display: block;
                            margin-bottom: 6px;
                            font-weight: bold;
                        ">
                            コンテスト種別
                        </label>

                        <select
                            id="novisteps-contest-type"
                            style="
                                width: 100%;
                                padding: 8px;
                                margin-bottom: 16px;
                                font-size: 16px;
                            "
                        >
                            ${contestTypeOptions}
                        </select>

                        <div style="
                            margin-bottom: 16px;
                        ">
                            <label style="
                                display: block;
                                margin-bottom: 6px;
                                font-weight: bold;
                            ">
                                回の範囲 [開始, 終了)
                            </label>

                            <label style="
                                display: flex;
                                align-items: center;
                                gap: 6px;
                                margin-bottom: 8px;
                                font-weight: normal;
                            ">
                                <input
                                    id="novisteps-contest-range-unlimited"
                                    type="checkbox"
                                >
                                回の範囲を指定しない
                            </label>

                             <div style="
                                 display: flex;
                                 align-items: center;
                                 gap: 8px;
                             ">
                            <div style="
                                display: flex;
                                align-items: center;
                                gap: 8px;
                            ">
                                <input
                                    id="novisteps-contest-start"
                                    type="number"
                                    min="1"
                                    placeholder="開始"
                                    style="
                                        width: 100%;
                                        padding: 8px;
                                        font-size: 16px;
                                        box-sizing: border-box;
                                    "
                                >

                                <span>〜</span>

                                <input
                                    id="novisteps-contest-end"
                                    type="number"
                                    min="1"
                                    placeholder="終了"
                                    style="
                                        width: 100%;
                                        padding: 8px;
                                        font-size: 16px;
                                        box-sizing: border-box;
                                    "
                                >
                            </div>
                        </div>

                         <div style="
                             display: flex;
                             justify-content: flex-end;
                             gap: 8px;
                         ">
                        <button
                            value="cancel"
                            style="padding: 7px 14px;"
                        >
                            キャンセル
                        </button>

                        <button
                            value="ok"
                            style="padding: 7px 14px;"
                        >
                            取得
                        </button>
                    </div>
                </form>
            `;
            document.body.appendChild(dialog);

            const unlimitedCheckbox = dialog.querySelector(
                '#novisteps-contest-range-unlimited'
            );

            const startInput = dialog.querySelector(
                '#novisteps-contest-start'
            );

            const endInput = dialog.querySelector(
                '#novisteps-contest-end'
            );

            unlimitedCheckbox.addEventListener('change', () => {
                startInput.disabled = unlimitedCheckbox.checked;
                endInput.disabled = unlimitedCheckbox.checked;
            });


            dialog.addEventListener('close', () => {
                const result = dialog.returnValue;

                if (result === 'ok') {
                    const grade = dialog.querySelector(
                        '#novisteps-grade'
                    ).value;


                    const type = dialog.querySelector(
                        '#novisteps-contest-type'
                    ).value;

                    const startInput = dialog.querySelector(
                        '#novisteps-contest-start'
                    );

                    const endInput = dialog.querySelector(
                        '#novisteps-contest-end'
                    );

                    const start = Number(startInput.value);
                    const end = Number(endInput.value);
                    
                    const unlimited = unlimitedCheckbox.checked;

                    if (!unlimited && (
                        !Number.isInteger(start) ||
                        !Number.isInteger(end) ||
                        start < 1 ||
                        end <= start
                    )) {
                        dialog.remove();
                        showMessage(
                            '回の範囲を正しく指定してください。\n' +
                            '例: [300, 400)'
                        );
                        resolve(null);
                        return;
                    }

                     resolve({
                         grade,
                         type,
                        start: unlimited ? 0 : start,
                        end: unlimited ? Infinity : end
                     });
                } else {
                    resolve(null);
                }

                dialog.remove();
            });

            dialog.showModal();
        });
    }

    /**
     * HTMLエスケープ。
     */
    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;

        return div.innerHTML;
    }

    function wait(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * メイン処理。
     */
    async function main() {
        const selection = await showGradeDialog();

        if (!selection) {
            return;
        }

        const {
            grade,
            type,
            start,
            end
        } = selection;

        contestFilter = {
            type,
            start,
            end
        };

        const gradeButton = findGradeButton(grade);

        if (!gradeButton) {
            showMessage(
                `${grade} のグレードボタンが見つかりませんでした。`
            );
            return;
        }

        await expandGrade(gradeButton);

        const container = findProblemContainer(gradeButton);

        if (!container) {
            showMessage(
                `${grade} の問題一覧を取得できませんでした。`
            );
            return;
        }
        const problems = getUnsolvedProblems(container);

        if (problems.length === 0) {
            showMessage(
                `${grade} に未ACの問題がありません。`
            );
            return;
        }

        const selected = chooseRandom(problems);

        if (!selected) {
            showMessage('問題の選択に失敗しました。');
            return;
        }

        moveToTop(selected);

        console.log(
            '[Novisteps Random Picker]',
            {
                grade,
                contestType: type || 'all',
                contestRange: end === Infinity
                    ? '指定なし'
                    : `[${start}, ${end})`,
                title: selected.title,
                url: selected.url,
                status: getProblemStatus(selected.row),
                candidates: problems.length
            }
        );
    }

    /*
     * ページ読み込み直後だとSvelte側のDOM生成が
     * 完了していない可能性があるので少し待つ。
     */
    wait(500).then(addPickerButton);
})();
