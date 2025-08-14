odoo.define('hr_xploria.employees.assets.management', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    var framework = require('web.framework');
    
    //Assets Tree View Action
    var hrms_employees_assets_tree_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            this.filter_dict = {};
            this.default_status_filter = 'All'
            self.search_data = {
                'order': 'ep.create_date desc',
                'start': 0,
                'length': 10
            };
        },
        
        events: {
            'click .employee_assets_tree': 'click_employee_assets_tree',
            'click .create_employee_asset_form': 'click_create_employee_asset_form',
            'change input[name=employee_assets_group_filter]':'change_employee_assets_group_filter',
            'click .check_all':'check_all',
            'click .chk': 'click_chk',
            'click .allocate_employee_assets_form': 'click_allocate_employee_assets_form',
            'click .deallocate_employee_assets_form': 'click_deallocate_employee_assets_form',
            'click .import_employee_asset_form': 'click_import_employee_asset_form',
            'click .download_employee_asset_template': 'click_download_employee_asset_template',
            'dragover #modalImportEmployeeAssetsDataLabel': 'dragPreventDefault',
            'dragenter #modalImportEmployeeAssetsDataLabel': 'dragPreventDefault',
            'drop #modalImportEmployeeAssetsDataLabel': 'dragPreventDefault',
            'change .modalImportEmployeeAssetsDataClass': 'changeEmployeeAssetsDataLabel',
            'click .import_uploaded_employee_asset': 'click_import_uploaded_employee_asset',
            //'change #asset_employee_select_id':'change_asset_employee_select_id',
            'click .delete_DocContent':'click_delete_import_file',
        },
        
        start: function() {
            var self = this;
            self.dpds = [{
                    'model': 'employee.profile',
                    'fields': ["id", "first_name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#asset_employee_select_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                }
            ];
            self.$el.empty();
            self.search_data['search'] = JSON.stringify({'status_filter':this.default_status_filter});
            $('.headerKeyAttributes').show();
            rpc.query({
                model: 'asset.equipments',
                method: 'get_employee_asset_data',
                args: [self.search_data],
            }).then(function(result) {
                var totalRecords = result.count;
                self.form_action_id = result['form_action_id'];
                self.fields = ["id","equipment_asset_id","equipment_name", "employee_name", "allocated_date", "serial_number", "category_name", "status", "device_status", "not_working_status"];
                var main_search = "";
                $('.headerKeyAttributes').empty().append(QWeb.render('EmployeesAssetsTreeHeader',{ 'session': session}));
                self.$el.append(QWeb.render('EmployeesAssetsTreeView', {
                    result: result.data, 'session': session
                }));
                var employees_assets_table = self.$el.find("#employees_assets_table").dataTable({
                    paging: true,
                    searching: true,
                    info: true,
                    "bLengthChange" : true,
                    "processing": true,
                    "serverSide": true,
                    order: [[ 1, "desc" ]],
                    "columnDefs": [
                        {
                            'targets': [0],
                            'orderable': false,
                            'searchable': false
                        },
                    ],
                    "oLanguage": {
                       "sInfo" : " _START_ - _END_ of _TOTAL_ entries", 
                    },
                    fnRowCallback: function(nRow, aData, iDisplayIndex) {
                        return nRow;
                    },
                    
                    // Will show datatable info only if the record count is more than 10
                    "fnDrawCallback": function(oSettings) {
                        if (totalRecords <= 10) {$('.dataTables_paginate').hide();}
                        else{$('.dataTables_paginate').show();}
                        if(totalRecords == 0){$('.dataTables_info').hide();}
                        else{$('.dataTables_info').show();}
                    },
                    
                    "ajax": function(data, callback, settings) {
                        var searchData = {};
                        searchData.start = data.start;
                        searchData.length = data.length;
                        searchData.order = self.fields[data.order[0].column] + ' ' + data.order[0].dir;
                        var filter_dict = {};
                        var dtsr = '';
                        var selectedStatus = [];
                        if (data.search.value.length > 0) {
                            dtsr = (self.$el.find('#employees_assets_search_filter').val().trim());
                            $('input:checkbox[name=employee_assets_group_filter]:checked').each(function(index){
                                selectedStatus[index] = $(this).val();
                            });
                            if(selectedStatus.length > 0){
                                filter_dict['status_filter']=selectedStatus;
                                //filter_dict['employee_id'] = self.$el.find("#asset_employee_select_id").val();
                                var dtsr_arr = dtsr.split(',');
                                if(JSON.stringify(dtsr_arr) == JSON.stringify(filter_dict['status_filter']))
                                {
                                    dtsr='';
                                }
                            }
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        } else {
                            //filter_dict['employee_id'] = self.$el.find("#asset_employee_select_id").val();
                            $('input:checkbox[name=employee_assets_group_filter]:checked').each(function(index){
                                selectedStatus[index] = $(this).val();
                            });
                            if(selectedStatus.length > 0){
                                filter_dict['status_filter']=selectedStatus;
                            }
                            //filter_dict['employee_id'] = self.$el.find("#asset_employee_select_id").val();
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        }
                        // replacing quotes to avoid issue in query
                        searchData.search = searchData.search.replace("'", "''");
                        if (self.filter_dict) {
                            $("input[aria-controls=employees_assets_table]").val(self.filter_dict['global_search_value'])
                        }
                        searchData.globalSearch = self.globalSearch;
                        rpc.query({
                            model: 'asset.equipments',
                            method: 'get_employee_asset_data',
                            args: [searchData],
                        }).then(function(result) {
                            totalRecords = result.count;
                            var resultData = {};
                            resultData['draw'] = data['draw'];
                            resultData['recordsTotal'] = totalRecords;
                            resultData['recordsFiltered'] = totalRecords;
                            resultData['data'] = result.data;
                            callback(resultData);
                            $('[data-bs-toggle="tooltip"]').each(function() {
                                var options = {html: true, title: $(this).attr('ttitle')};
                                $(this).tooltip(options);
                            });
                        });
                    },
                    
                    createdRow: function(row, data, index) {
                        if (self.filter_dict) {
                            $("input[aria-controls=employees_assets_table]").val(self.filter_dict['global_search_value'])
                        }
                        if (!$(row).hasClass('employee_assets_tree_row')) {
                            var renRow = QWeb.render('employees_assets_new_row', {res: data, session: session});
                            var newRow = jQuery.parseHTML(renRow)[1].cells;
                            var i = 0;
                            var selectedStatus = [];
                        	$('input:checkbox[name=employee_assets_group_filter]:checked').each(function(index){
                                selectedStatus[index] = $(this).val();
                            });
                            $(row).find('td').each(function() {
                                $(this).html(newRow[i].innerHTML);
                                $(this).attr("style",$(newRow[i]).attr("style")); 
                                if(i != 0){
                                    $(this).attr('id', data[0]);
                                    $(this).addClass('employee_assets_tree');
                                }
                                if(i==9){
                                	if ($.inArray('Not Working', selectedStatus) === 0){
                                    	$(this).attr('style','');
                                    	$(".assets_comment_header").attr('style','');
                                    } else{
                                    	$(this).attr('style','display:none !important;');
                                    	$(".assets_comment_header").attr('style','display:none !important;');
                                    }
                                }
                                i++;
                            });
/*                            $(row).attr('id', data[0]);
                            $(row).addClass('employee_assets_tree');*/
                        }
                        var count = 0;
                        $('[data-bs-toggle="tooltip"]').each(function() {
                            var options = {html: true, title: $(this).attr('ttitle')};
                            $(this).tooltip(options);
                        });
                    },
                    
                    deferLoading: totalRecords
                });
                
                self.dpd_load();
                self.$el.find('.dataTables_filter input').attr("placeholder", "Search...");
                self.$el.find('.dataTables_filter').hide();
                $('#employees_assets_search_filter').bind('keyup', function(event) {
                    self.filter_dict['global_search_value'] = $('#employees_assets_search_filter').val();
                    var employee_profile_exit_tree_view_table_search = self.$el.find('#employees_assets_table').DataTable();
                    employee_profile_exit_tree_view_table_search.search(self.filter_dict).draw();
                });
            });
        },
        
        dpd_load: function(data) {
            var self = this;
            var dpds = self.dpds;
            $.each(dpds, function(index) {
                var dpd = dpds[index];
                if ($(dpd.elementId).closest('.modal-content').length != 0)
                    var dropdownParent = $(dpd.elementId).closest('.modal-content');
                else
                    var dropdownParent = $(document.body)
                self.$(dpd.elementId).select9({
                    allowClear: true,
                    ajax: {
                        url: function(params) {
                            return '/FetchDropdownData';
                        },
                        quietMillis: 200,
                        data: function(params) {
                            var query = {
                                search: params.term, //search term
                                page: params.page - 1 || 0, // page number
                                fields: dpd.fields,
                                model: dpd.model,
                                filterFields: dpd.filter,
                                operator: dpd.operator,
                                sorting_field: dpd.sorting_field
                            }
                            query['current_field_id'] = dpd.elementId;
                            return query;
                        },
                        processResults: function(data, params) {
                            var results = [];
                            //var index = 0
                            var total_count = 0;
                            var page = params.page || 1;
                            var ip_data = jQuery.parseJSON(data)
                            total_count = ip_data.total_count
                            return {
                                results: ip_data.results,
                                pagination: {
                                    more: (page * 10) < total_count
                                }
                            };
                        }
                    },
                    dropdownParent: dropdownParent
                }).on('select9:opening', function(e) {
                    $(this).data('select9').$dropdown.find(':input.select9-search__field').attr('placeholder', 'Search...');
                });
            });
        },
        
        click_create_employee_asset_form: function(event) {
            var self = this;
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hrms.employees.assets.form.view',
                'target': 'current',
                'id': self.form_action_id,
                'form_id': false,
                'is_create': true,
            });
            self.destroy();
        },
        
        click_import_employee_asset_form: function() {
            var self = this;
            var self = this;
            self.$el.find("#modalImportEmployeeAssets").modal("show");
            self.$el.find("#modalImportEmployeeAssets .modalImportEmployeeAssetsDataClass").val('');
            self.$el.find("#modalImportEmployeeAssets .modalImportEmployeeAssetsDataDataDocRowsUL").empty();
        },
        
        click_download_employee_asset_template: function(event){
			var self = this;
			session.get_file({url:'/download_employee_import_asset_template'});
		},
		
		dragPreventDefault: function(event){
            var self = this;
            event.preventDefault();
            event.stopPropagation();
            if(event.type == 'drop'){
                self.changeEmployeeAssetsDataLabel(event, event.originalEvent.dataTransfer.files);
            }
        },
        
        changeEmployeeAssetsDataLabel : function(event,ipfiles=[]){
            var self = this;
            $(event.currentTarget).parents('.modalImportEmployeeAssetsDetailsDiv').find('.modalImportEmployeeAssetsData_warning').show();
            $(event.currentTarget).parents('.modalImportEmployeeAssetsDetailsDiv').find(".modalImportEmployeeAssetsData_warning").removeClass("text-danger");
            if(ipfiles && ipfiles.length){
                var files = ipfiles;
            }
            else{
                var files = $(event.currentTarget).prop('files');
            }
            var total_length = $(event.currentTarget).parents('.modalImportEmployeeAssetsDetailsDiv').find('.separateDocContent').length + files.length;
            if(files && files.length == 1 && total_length == 1){
                $.each(files, function (i) {
                    var data = {};
                    var reg = /(.*?)\.(xls|xlsx)$/i;
                    if(files[i].name.match(reg)){
                        $(event.currentTarget).parents('.modalImportEmployeeAssetsDetailsDiv').find('.modalImportEmployeeAssetsData_warning').removeClass("text-danger");
                        var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                                $(event.currentTarget).parents('.modalImportEmployeeAssetsDetailsDiv').find('.modalImportEmployeeAssetsDataDataDocRows').show();
                                $(event.currentTarget).parents('.modalImportEmployeeAssetsDetailsDiv').find('.modalImportEmployeeAssetsData_warning').removeClass("text-danger");
                                data['file_name'] = files[i].name;
                                data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
                                data['file_size'] = Math.floor(files[i].size/1000);
                                data['file'] =  upload.target.result.split(',')[1];
                                $(event.currentTarget).parents('.modalImportEmployeeAssetsDetailsDiv').find('.modalImportEmployeeAssetsDataDataDocRowsUL').append(QWeb.render('separateViewDocs', {'res':data,'isDelVis':true}))
                       }
                   }
                   else{
                        $(event.currentTarget).parents('.modalImportEmployeeAssetsDetailsDiv').find('.modalImportEmployeeAssetsData_warning').addClass("text-danger");
                    }
                });
            }
            else{
                $(event.currentTarget).parents('.modalImportEmployeeAssetsDetailsDiv').find('.modalImportEmployeeAssetsData_warning').addClass("text-danger");
            }
        },
        
        click_delete_import_file: function(event){
			var self = this;
			self.$el.find("#modalImportEmployeeAssets .modalImportEmployeeAssetsDataDataDocRowsUL").empty();
			self.$el.find("#modalImportEmployeeAssets .modalImportEmployeeAssetsDataClass").val('');
        },
		
		click_import_uploaded_employee_asset: function(event){
			var self = this;
            var data = {};
            var validation_flag = true;
            var error_message = ''
            data['fileObj'] = self.$el.find('#modalImportEmployeeAssets .modalImportEmployeeAssetsDataDataDocRowsUL .DocContent_doc').attr('data');

            if(!data['fileObj']){
               validation_flag = false;
               error_message += '<li>Import File not found</li>'
            }
            if(validation_flag == true){
                    rpc.query({
                    model: 'asset.equipments',
                    method: 'import_uploaded_assets',
                    args: [data],
                }).then(function(result) {
                    self.$el.find('#modalImportEmployeeAssets').modal('hide');
                    self.start();
                });
            }
            else{
				 $.toast({
                    text: error_message,
                    heading: "Warning",
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right', 
                    loader: true,  
                    stack : 1,
                    hideAfter : 5000, 
                    loaderBg: '#FFB91D'  
                });
			}
		},
        
        change_asset_employee_select_id: function(event) {
            var self = this;
            var filter_dict = {};
            var selectedStatus = [];
            
            var employee_assets_table = self.$el.find('#employees_assets_table').DataTable();
            filter_dict['employee_id'] = self.$el.find("#asset_employee_select_id").val();
            employee_assets_table.search(filter_dict['employee_id']).draw();
        },
        
        change_employee_assets_group_filter: function(event) {
            var self = this;
            var filter_dict = {};
            var selectedStatus = [];
            
            if($(event.currentTarget).val()=='All'){
                $('input:checkbox[name=employee_assets_group_filter]').prop('checked',false)
                self.$el.find('#employee_assets_all').prop('checked',true);
            }
            else{
                self.$el.find('#employee_assets_all').prop('checked',false);
            }

            if($(event.currentTarget).val()=='Not Working'){
                $('input:checkbox[name=employee_assets_group_filter]').prop('checked',false)
                self.$el.find('#employee_assets_notworking').prop('checked',true);
            }
            else{
                self.$el.find('#employee_assets_notworking').prop('checked',false);
            }

            $('input:checkbox[name=employee_assets_group_filter]:checked').each(function(index){
                selectedStatus[index] = $(this).val();
            });
            filter_dict['status_filter']=selectedStatus;
            var employee_assets_table = self.$el.find('#employees_assets_table').DataTable();
                
            if(selectedStatus.length > 0){
                employee_assets_table.search(filter_dict['status_filter']).draw();
            }
            else{
                self.$el.find('#employee_assets_all').prop('checked',true);
                employee_assets_table.search([]).draw();
            }
        },
        
        check_all: function(event){
            var self = this;
            var check=$('.check_all').prop('checked');
            $('.chk').prop('checked', check);
            var ids = self.get_selected_ids();
            if(ids.length > 0){
                $('.employee_selected_action').show();
                self.$el.find(".select_tree_view_filter").show();
            }else{
                $('.employee_selected_action').hide();
                self.$el.find(".select_tree_view_filter").hide();
            }
        },
        
        click_chk: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            if(ids.length > 0){
                $('.employee_selected_action').show();
                self.$el.find(".select_tree_view_filter").show();
            }else{
                $('.employee_selected_action').hide();
                self.$el.find(".select_tree_view_filter").hide();
            }
        },
        
        click_deallocate_employee_assets_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            if(ids.length > 0){
                rpc.query({
                    model: 'asset.equipments',
                    method: 'deallocate_employee_assets',
                    args: [ids],
                }).then(function(result) {
                    $.toast({
                        heading: 'Success',
                        text: "Deallocated Successfully",
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right', 
                        loader: true,  
                        hideAfter : 3000, 
                        stack : 1,
                        loaderBg: '#FFB91D'  
                    });
                    self.start();
                });
            }
        },
        
        click_allocate_employee_assets_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            var employee_id = self.$el.find("#asset_employee_select_id").val();
            if(!employee_id){
                self.$el.find("#asset_employee_select_id").siblings(".select9-container").find(".select9-selection").addClass('border-danger');
                $.toast({
                    heading: 'Warning',
                    text: 'Please select the employee to allocate the asset',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right', 
                    loader: true,
                    stack : 1,  
                    hideAfter : 5000,
                    loaderBg: '#FFB91D'  
                });
            }
            else{
                self.$el.find("#asset_employee_select_id").siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
                if(ids.length > 0){
                    rpc.query({
                        model: 'asset.equipments',
                        method: 'allocate_employee_assets',
                        args: [ids, employee_id],
                    }).then(function(result) {
                        $.toast({
                            heading: 'Success',
                            text: "Allocated Successfully",
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            hideAfter : 3000, 
                            stack : 1,
                            loaderBg: '#FFB91D'  
                        });
                        self.$el.find('#asset_employee_select_id').val(null).trigger('change');
                        self.start();
                    });
                }
            }
        },
        
        click_employee_assets_tree: function(event) {
            var self = this;
            sessionStorage.setItem('asset_data_id', JSON.stringify({
                "id": $(event.currentTarget).closest('td').attr('id')
            }));
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hrms.employees.assets.form.view',
                'target': 'current',
                'id': self.form_action_id,
                'form_id': $(event.currentTarget).closest('td').attr('id'),
            });
            self.destroy();
        },
        
        get_selected_ids: function(){
                var self=this;          
                var selectedIds=[];
                $('.chk').each(function(element){
                    var element=$(this)[0];
                    if($(element).prop('checked')){
                        selectedIds.push(parseInt(element.id));
                    }
                });     
                return selectedIds;
            },
        
        destroy: function() {
            $('.headerKeyAttributes').empty();
            this._super.apply(this, arguments);
        },
        
    });
    
    //Assets Form View Action
    var hrms_employees_assets_form_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            self.AssetId = options.form_id || false;
            self.is_create = options.is_create || false;
            if (self.is_create == false) {
                if (sessionStorage.getItem('asset_data_id') === null) {
                    this.do_action({
                        type: 'ir.actions.client',
                        tag: 'hrms.employees.assets.tree.view',
                        target: 'current',
                    });
                } else {
                    var employee_asset_session = JSON.parse(sessionStorage.getItem('asset_data_id'));
                    self.AssetId = employee_asset_session['id'];
                }
            }
        },
        
        events: {
            'click .evi-calender-alt-2': 'click_init_calendar_icon',
            'click #action_save_asset_form': 'click_action_save_asset_form',
            'click .back_asset_tree_view': 'click_back_asset_tree_view',
            'click .update_asset_device_form': 'click_update_asset_device_form',
            'click .save_update_asset_device_form': 'click_save_update_asset_device_form',
            'click .delete_asset_profile_form': 'click_delete_asset_profile_form',
        },
        
        start: function() {
            var self = this;
            self.dpds = [{
                    'model': 'equipment.category',
                    'fields': ["id", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employee_asset_equip_category',
                    'event': ['keyup'],
                    'sorting_field': ["name"],
                }, {
                    'model': 'equipment.publisher',
                    'fields': ["id", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employee_asset_equip_publisher',
                    'event': ['keyup'],
                    'sorting_field': ["name"],
                }, {
                    'model': 'res.partner',
                    'fields': ["id", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employee_asset_equip_provider',
                    'event': ['keyup'],
                    'sorting_field': ["display_name"],
                },
            ]
            self.$el.empty();
            rpc.query({
                model: 'asset.equipments',
                method: 'get_asset_management_details',
                args: [{
                    'employee_asset_id': parseInt(self.AssetId),
                }],
            }).then(function(result) {
                var employee_asset_data = result['employee_asset_obj'][0];
                self.data = employee_asset_data || [];
                $('.headerKeyAttributes').empty().append(QWeb.render('AssetProfileFormHeader', {
                    session: session, recordId: self.AssetId, data: self.data
                }));
                self.$el.append(QWeb.render('AssetProfileFormView', {
                        data: self.data, session: session,
                }));
                
                self.dpd_load(self.data);
                ajax.jsonRpc('/web/dataset/call', 'call', {
                    model: 'asset.equipments', 
                     method: 'get_asset_allocations', 
                     args:[self.AssetId],
                }).then(function (result) {
                    if(result){
                        self.$el.find('#asset_allocation_div').empty().append(QWeb.render('EmployeeAssetAllocations',{ 'session': session, 'data': result}));
                    }
                }).guardedCatch(function(error, event) {
                    console.log("Error: ", error)
                });
                ajax.jsonRpc('/web/dataset/call', 'call', {
                    model: 'asset.equipments', 
                     method: 'get_asset_audits', 
                     args:[self.AssetId],
                }).then(function (result) {
                    if(result){
                        self.$el.find('#asset_audit_div').empty().append(QWeb.render('EmployeeAssetAudits',{ 'session': session, 'data': result}));
                    }
                }).guardedCatch(function(error, event) {
                    console.log("Error: ", error)
                });
                self.$el.find('.date-picker').datepicker({
                    format: 'dd/mm/yyyy',//session.date_format,
                    autoclose: true,
                    maxViewMode: 'years',
                    todayBtn: "linked",
                 });
                 self.$el.find('#employee_asset_equip_notes').ckeditor({
                    removePlugins: 'sourcearea',
                    height: '315px',
                    width:'100%',
                    resize_enabled : false,
                    removePlugins: 'pastefromword',
                    forcePasteAsPlainText : false,
                    basicEntities : true,
                    entities : true,
                    entities_latin : false,
                    entities_greek : false,
                    entities_processNumerical : false,
                    fillEmptyBlocks : function (element) {return true;},
                });
            });
        },
        
        dpd_load: function(data) {
            var self = this;
            var dpds = self.dpds;
            $.each(dpds, function(index) {
                var dpd = dpds[index];
                if ($(dpd.elementId).closest('.modal-content').length != 0)
                    var dropdownParent = $(dpd.elementId).closest('.modal-content');
                else
                    var dropdownParent = $(document.body)
                self.$(dpd.elementId).select9({
                    tags: true ? dpd.model != 'res.partner' : false,
                    allowClear: true,
                    ajax: {
                        url: function(params) {
                            return '/FetchDropdownData';
                        },
                        quietMillis: 200,
                        data: function(params) {
                            var query = {
                                search: params.term, //search term
                                page: params.page - 1 || 0, // page number
                                fields: dpd.fields,
                                model: dpd.model,
                                filterFields: dpd.filter,
                                operator: dpd.operator,
                                sorting_field: dpd.sorting_field
                            }
                            query['current_field_id'] = dpd.elementId;
                            return query;
                        },
                        processResults: function(data, params) {
                            var results = [];
                            //var index = 0
                            var total_count = 0;
                            var page = params.page || 1;
                            var ip_data = jQuery.parseJSON(data)
                            total_count = ip_data.total_count
                            return {
                                results: ip_data.results,
                                pagination: {
                                    more: (page * 10) < total_count
                                }
                            };
                        }
                    },
                    dropdownParent: dropdownParent
                }).on('select9:opening', function(e) {
                    $(this).data('select9').$dropdown.find(':input.select9-search__field').attr('placeholder', 'Search...');
                }).on('select9:select', function(e) {
                    var data = e.params.data;
                    if(data['id'] == data['text']){
                        rpc.query({
                            model: dpd.model,
                            method: 'create_dpd_data',
                            args: [data],
                        }).then(function(result) {
                            $(e.currentTarget).empty().append(`<option value="`+result['id']+`">`+result['text']+`</option>`).val(result['id']).trigger('change');
                        });
                    }
                });
            });
        },
        
        click_init_calendar_icon: function(event){
            $(event.currentTarget).parent('a').siblings('input').focus();
            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
        },
        
        click_action_save_asset_form: function(event){
            var self = this;
            var data = self.get_form_data();
            var is_validated = self.validate_data(event, data);
            if(is_validated){
                rpc.query({
                    model: 'asset.equipments',
                    method: 'save_equipment_assets_data',
                    args: [data],
                }).then(function(result) {
                    $.toast({
                        heading: 'Success',
                        text: "Saved Successfully",
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right', 
                        loader: true,  
                        hideAfter : 3000, 
                        stack : 1,
                        loaderBg: '#FFB91D'  
                    });
                    self.AssetId = result;
                    self.create = false;
                    self.start();
                });
            }
        },
        
        validate_data: function(event, data){
            var self = this;
            var is_validated = true;
            if('name' in data && data['name']){
                self.$el.find("#employee_asset_equip_name").removeClass('border-danger');
            } else {
                self.$el.find("#employee_asset_equip_name").addClass('border-danger');
                is_validated = false;
            }
            if('category_id' in data && data['category_id']){
                self.$el.find("#employee_asset_equip_category").siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
            } else {
                self.$el.find("#employee_asset_equip_category").siblings(".select9-container").find(".select9-selection").addClass('border-danger');
                is_validated = false;
            }
            if('partner_id' in data && data['partner_id']){
                self.$el.find("#employee_asset_equip_provider").siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
            } else {
                self.$el.find("#employee_asset_equip_provider").siblings(".select9-container").find(".select9-selection").addClass('border-danger');
                is_validated = false;
            }
            /*if('publisher_id' in data && data['publisher_id']){
                self.$el.find("#employee_asset_equip_publisher").siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
            } else {
                self.$el.find("#employee_asset_equip_publisher").siblings(".select9-container").find(".select9-selection").addClass('border-danger');
                is_validated = false;
            }*/
            
            if('model' in data && data['model']){
                self.$el.find("#employee_asset_equip_model").removeClass('border-danger');
            } else {
                self.$el.find("#employee_asset_equip_model").addClass('border-danger');
                is_validated = false;
            }
            if('serial_no' in data && data['serial_no']){
                self.$el.find("#employee_asset_equip_serial_no").removeClass('border-danger');
            } else {
                self.$el.find("#employee_asset_equip_serial_no").addClass('border-danger');
                is_validated = false;
            }
            return is_validated;
        },
        
        get_form_data: function(event){
            var self = this;
           var data = {};
           data['id'] = parseInt(self.AssetId);
           data['name'] = self.$el.find("#employee_asset_equip_name").val();
           
           if(self.$el.find("#employee_asset_equip_category").val()){
            data['category_id'] = parseInt(self.$el.find("#employee_asset_equip_category").val());
           } else{
            data['category_id'] = self.$el.find("#employee_asset_equip_category").val();}
            
            if(self.$el.find("#employee_asset_equip_publisher").val()){
            data['publisher_id'] = parseInt(self.$el.find("#employee_asset_equip_publisher").val());
           } else{
            data['publisher_id'] = parseInt(self.$el.find("#employee_asset_equip_publisher").val());}
            
            if(self.$el.find("#employee_asset_equip_provider").val()){
            data['partner_id'] = parseInt(self.$el.find("#employee_asset_equip_provider").val());
           } else{
            data['partner_id'] = self.$el.find("#employee_asset_equip_provider").val();}
            
           data['warranty_date'] = self.$el.find("#employee_asset_equip_warranty_date").val();
           data['model'] = self.$el.find("#employee_asset_equip_model").val();
           data['serial_no'] = self.$el.find("#employee_asset_equip_serial_no").val();
           data['cost'] = self.$el.find("#employee_asset_equip_cost").val();
           data['note'] = CKEDITOR.instances['employee_asset_equip_notes'].getData();
           return data;
        },
        
        click_back_asset_tree_view: function(event){
            var self = this;
            self.do_action({
                type: 'ir.actions.client',
                tag: 'hrms.employees.assets.tree.view',
                target: 'current',
            });
            self.destroy();
        },
        
        click_update_asset_device_form: function(event){
            var self = this;
            self.$el.find("#modalUpdateAssetStatus").modal('show');
        },
        
        click_delete_asset_profile_form: function(event){
            var self = this;
            swal({
                title: "Warning",
                  text: "Do you really want to Delete the record ?",
                  type: "warning",
                  showCancelButton: true,
                  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
                  closeOnConfirm: true,
                },
                function(isconfirm){
                if(isconfirm){
		            rpc.query({
		                model: 'asset.equipments',
		                method: 'delete_equipment_asset',
		                args: [self.AssetId],
		            }).then(function() {
		            	self.do_action({
		                    type: 'ir.actions.client',
		                    tag: 'hrms.employees.assets.tree.view',
		                    target: 'current',
		                });
		                self.destroy();
		            });
                } 
            })
        },

        click_save_update_asset_device_form: function(event){
            var self = this;
            var asset_status = self.$el.find("#assets_device_status").val();
            var comments = self.$el.find("#asset_update_status_comments").val();
            var validated = true;
            if(!asset_status.trim()){
                self.$el.find("#assets_device_status").addClass("border-danger");
                validated = false;
            }
            else{
                self.$el.find("#assets_device_status").removeClass("border-danger");
            }
            if(!comments.trim()){
                self.$el.find("#asset_update_status_comments").addClass("border-danger");
                validated = false;
            }
            else{
                self.$el.find("#asset_update_status_comments").removeClass("border-danger");
            }
            if(validated){
                rpc.query({
                    model: 'asset.equipments',
                    method: 'update_equipment_status_data',
                    args: [{'asset_id':self.AssetId,'status':asset_status, 'comments':comments}],
                }).then(function(result) {
                    self.start();
                });
            }
        },
        
        destroy: function() {
            $('.headerKeyAttributes').empty();
            if (sessionStorage.getItem('asset_data_id') === null) {} else {
                sessionStorage.removeItem('asset_data_id');
            }
            this._super.apply(this, arguments);
        },
    });
    
     // Add Exteneded Action to Core Registry
    core.action_registry.add('hrms.employees.assets.tree.view', hrms_employees_assets_tree_view_action);
    core.action_registry.add('hrms.employees.assets.form.view', hrms_employees_assets_form_view_action);
    
});