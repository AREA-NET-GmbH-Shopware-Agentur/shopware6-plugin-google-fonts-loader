const { Component, State, Mixin } = Shopware;
const { Criteria } = Shopware.Data;
const { mapPropertyErrors } = Shopware.Component.getComponentHelper();
const utils = Shopware.Utils;

import template from './index.html.twig';
import './index.scss';

Component.register('areanet-google-fonts-loader-detail', {
    template,

    inject: [
        'repositoryFactory',
        'systemConfigApiService',
        'customApiService'
    ],

    mixins: [
        Mixin.getByName('notification'),
        Mixin.getByName('placeholder'),
    ],

    props: {
        fontId: {
            type: String,
            required: false,
            default() {
                return null;
            },
        },
    },

    shortcuts: {
        'SYSTEMKEY+S': 'onSave',
        ESCAPE: 'onAbortButtonClick'
    },

    data() {
        return {
            font: [],
            processSuccess: false,
            identifier: '',
            isLoading: false,
        };
    },

    created() {
        this.createdComponent();
    },

    watch: {
        fontId() {
            this.createdComponent();
        },
    },

    computed: {
        fontRepository() {
            return this.repositoryFactory.create('areanet_google_font');
        },

        fontCriteria() {
            return (new Criteria(1, 1)).addAssociation('salesChannels');
        },

        fontTypeOptions() {
            return [
                {
                    id: 1,
                    value: 'googlefonts',
                    label: this.$tc('areanet-google-fonts-loader.detail.selectGooglefonts'),
                },
                {
                    id: 2,
                    value: 'zip',
                    label: this.$tc('areanet-google-fonts-loader.detail.selectZip'),
                },
            ];
        },
    },

    methods: {
        async createdComponent() {
            if(this.isCreateMode) {
                if (Shopware.Context.api.languageId !== Shopware.Context.api.systemLanguageId) {
                    Shopware.State.commit('context/setApiLanguageId', Shopware.Context.api.languageId)
                }

                if (!Shopware.State.getters['context/isSystemDefaultLanguage']) {
                    Shopware.State.commit('context/resetLanguageToDefault');
                }
            }

            await Promise.all([
                this.getFont(),
            ]);

            if (!this.font.type) {
                this.font.type = 'googlefonts';
            }

            if (!this.font.css) {
                this.font.css = "@font-face {\n" +
                    "    font-family: '';\n" +
                    "    font-style: normal;\n" +
                    "    font-weight: 500;\n" +
                    "    src: url('/bundles/areanetgooglefontsloader/fonts/dateiname.woff2') format('woff2');\n" +
                    "}";
            }

            this.isLoading = false;
        },

        async getFont() {
            this.fontRepository
                .get(this.$route.params.id, Shopware.Context.api, this.fontCriteria)
                .then((entity) => {
                    this.font = entity;
                });
        },

        async onClickSave() {
            if(this.font.type === "zip") {
                if(await this.uploadZip()) {
                    this.font.downloaded = true;
                }
            }

            this.isLoading = true;
            this.fontRepository
                .save(this.font, Shopware.Context.api)
                .then(() => {
                    this.getFont();
                    this.isLoading = false;
                    this.processSuccess = true;

                    if(this.font.type === "googlefonts") {
                        this.loadFont(this.font.id);
                        this.createNotificationSuccess({
                            title: this.$t('areanet-google-fonts-loader.notification.successTitle'),
                            message: this.$tc('areanet-google-fonts-loader.notification.success')
                        });
                    }
                }).catch((exception) => {
                this.isLoading = false;
                this.createNotificationError({
                    title: this.$t('areanet-google-fonts-loader.notification.errorTitle'),
                    message: exception
                });
            });
        },

        saveFinish() {
            this.processSuccess = false;
        },

        async loadFont(id) {
            if(this.font.downloaded !== true && this.font.active) {
                const response = await this.systemConfigApiService.getValues('AreanetGoogleFontsLoader.config');
                const googleAPIKey = response['AreanetGoogleFontsLoader.config.googleAPIKey'];

                if(!googleAPIKey) {
                    this.createNotificationError({
                        title: this.$t('areanet-google-fonts-loader.notification.errorTitle'),
                        message: this.$t('areanet-google-fonts-loader.notification.noApiKey')
                    });
                } else {
                    const script = document.createElement('script');
                    script.src = "https://apis.google.com/js/api.js";
                    script.async = true;
                    script.onload = () => {
                        gapi.load('client', () => {
                            gapi.client.setApiKey(googleAPIKey);
                            gapi.client.load("https://www.googleapis.com/discovery/v1/apis/webfonts/v1/rest")
                                .then(() => {
                                    gapi.client.webfonts.webfonts.list({
                                        "capability": [
                                            "WOFF2",
                                            "CAPABILITY_UNSPECIFIED"
                                        ],
                                        "family": [
                                            this.font.name
                                        ],
                                        "subset": "latin-ext"
                                    })
                                        .then(async (response) => {
                                            if(response.result.items.length) {
                                                if (response.result.items.length) {
                                                    let notification = await this.customApiService.downloadFont(response.result.items, id);

                                                    if(notification.status === 200) {
                                                        this.createNotificationSuccess({
                                                            title: this.$t('areanet-google-fonts-loader.notification.successTitle'),
                                                            message: this.$tc('areanet-google-fonts-loader.notification.successDownload')
                                                        });
                                                    } else {
                                                        this.createNotificationError({
                                                            title: this.$t('areanet-google-fonts-loader.notification.errorTitle'),
                                                            message: notification.message
                                                        });
                                                    }
                                                } else {
                                                    this.createNotificationError({
                                                        title: this.$t('areanet-google-fonts-loader.notification.errorTitle'),
                                                        message: this.$t('areanet-google-fonts-loader.notification.notFound')
                                                    });
                                                }
                                            } else {
                                                this.createNotificationError({
                                                    title: this.$t('areanet-google-fonts-loader.notification.errorTitle'),
                                                    message: this.$t('areanet-google-fonts-loader.notification.notFound')
                                                });
                                            }
                                        }, (err) => {
                                            if(err.result.error.message === "Requested entity was not found.") {
                                                this.createNotificationError({
                                                    title: this.$t('areanet-google-fonts-loader.notification.errorTitle'),
                                                    message: this.$t('areanet-google-fonts-loader.notification.notFound')
                                                });
                                            } else {
                                                this.createNotificationError({
                                                    title: this.$t('areanet-google-fonts-loader.notification.errorTitle'),
                                                    message: err
                                                });
                                            }
                                        });
                                }, (err) => {
                                    this.createNotificationError({
                                        title: this.$t('areanet-google-fonts-loader.notification.errorTitle'),
                                        message: err
                                    });
                                });
                        });
                    };
                    document.head.appendChild(script);
                }
            }
        },

        async uploadZip() {
            if(this.font.downloaded !== true) {
                if (this.font.zip) {
                    const formData = new FormData();
                    formData.append('zip', this.font.zip);

                    let notification = await this.customApiService.uploadZip(formData);

                    if (notification.status === 200) {
                        this.createNotificationSuccess({
                            title: this.$t('areanet-google-fonts-loader.notification.successTitle'),
                            message: this.$tc('areanet-google-fonts-loader.notification.successDownload')+"<br><br>"+this.$tc('areanet-google-fonts-loader.notification.zipfiles')+notification.message
                        });

                        return true;
                    } else {
                        this.createNotificationError({
                            title: this.$t('areanet-google-fonts-loader.notification.errorTitle'),
                            message: notification.message
                        });
                        return false;
                    }
                } else {
                    this.createNotificationError({
                        title: this.$t('areanet-google-fonts-loader.notification.errorTitle'),
                        message: this.$t('areanet-google-fonts-loader.notification.notFound')
                    });
                    return false;
                }
            }
            return false;
        }
    }
});
